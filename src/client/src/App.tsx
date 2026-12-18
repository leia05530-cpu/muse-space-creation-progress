import { useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, fileToBase64 } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Ev = State["events"][number];
type Comic = State["comics"][number];
type Project = State["projects"][number];
type Tab = "today" | "calendar" | "diary" | "comics" | "cos";

const STAGES = ["分镜", "草稿", "线稿", "上色", "排版", "发布"] as const;
const KINDS = ["日程", "截稿", "活动", "照片", "纪念"] as const;
const MOODS = ["开心", "满足", "平静", "疲惫", "焦虑", "灵感爆发"];
const KIND_COLOR: Record<string, string> = {
  日程: "var(--indigo)", 截稿: "var(--accent)", 活动: "var(--teal)", 照片: "var(--mustard)", 纪念: "#9a5b8f",
};

function pad(n: number) { return String(n).padStart(2, "0"); }
function toKey(d: Date) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function todayKey() { return toKey(new Date()); }
function daysUntil(key: string): number | null {
  if (!key) return null;
  const a = new Date(`${todayKey()}T00:00:00`).getTime();
  const b = new Date(`${key}T00:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}
function countdownLabel(key: string): string {
  const d = daysUntil(key);
  if (d === null) return "";
  if (d === 0) return "就是今天！";
  if (d > 0) return `还剩 ${d} 天`;
  return `已过 ${-d} 天`;
}
function fmtDate(key: string) {
  const d = new Date(`${key}T00:00:00`);
  const wk = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()] ?? "";
  return `${d.getMonth() + 1}月${d.getDate()}日 周${wk}`;
}

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const [tab, setTab] = useState<Tab>("today");
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  if (state.isPending) return <div className="min-h-screen bg-[var(--bg)] p-8 text-center text-[var(--dim)]">翻开手帐中…</div>;
  if (state.error || !state.data) return <div className="min-h-screen bg-[var(--bg)] p-8 text-center text-[var(--accent)]">手帐打不开了，稍后再试。</div>;
  const data = state.data;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto max-w-3xl px-4 pb-28 pt-4">
        {!data.profile.onboarded && <Onboarding onDone={invalidate} />}
        {tab === "today" && <Today data={data} go={setTab} invalidate={invalidate} />}
        {tab === "calendar" && <CalendarTab data={data} invalidate={invalidate} />}
        {tab === "diary" && <DiaryTab data={data} invalidate={invalidate} />}
        {tab === "comics" && <ComicsTab data={data} invalidate={invalidate} />}
        {tab === "cos" && <CosTab data={data} invalidate={invalidate} />}
        {data.hasExamples && <ClearExamples invalidate={invalidate} />}
      </main>
      <nav aria-label="手帐分册" className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border)] bg-[var(--surface)] pb-safe">
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {([
            ["today", "今日页"], ["calendar", "日历"], ["diary", "日记"], ["comics", "漫画"], ["cos", "道具"],
          ] as [Tab, string][]).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}
              className={`py-3 text-sm ${tab === key ? "font-bold text-[var(--accent)]" : "text-[var(--dim)]"}`}>
              <span className={tab === key ? "border-b-2 border-[var(--accent)] pb-0.5" : ""}>{label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

function ClearExamples({ invalidate }: { invalidate: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const clear = useMutation({ mutationFn: () => api.clearExamples({}), onSuccess: invalidate });
  return (
    <div className="mt-8 rounded-[var(--radius)] border border-dashed border-[var(--border)] bg-[var(--surface)] p-3 text-sm">
      {confirm ? (
        <div className="flex flex-wrap items-center gap-2">
          <span>确定清空全部示例？自己填的内容不受影响。</span>
          <button type="button" onClick={() => clear.mutate()} disabled={clear.isPending}
            className="rounded-full bg-[var(--accent)] px-4 py-1.5 font-medium text-[var(--on-accent)]">确定清空</button>
          <button type="button" onClick={() => setConfirm(false)} className="rounded-full border border-[var(--border)] px-4 py-1.5">取消</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[var(--dim)]">页面里带「示例」的是演示数据，熟悉后可一键清掉。</span>
          <button type="button" onClick={() => setConfirm(true)} className="rounded-full border border-[var(--accent)] px-4 py-1.5 font-medium text-[var(--accent)]">清空示例</button>
        </div>
      )}
    </div>
  );
}

function Onboarding({ onDone }: { onDone: () => void }) {
  const [nickname, setNickname] = useState("");
  const [motto, setMotto] = useState("");
  const [err, setErr] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveProfile({ nickname: nickname.trim(), motto: motto.trim() }),
    onSuccess: onDone,
    onError: () => setErr("保存失败，再试一次。"),
  });
  return (
    <section aria-label="首次填写" className="paper-grid relative mb-5 rounded-[var(--radius)] border border-[var(--border)] p-5 shadow-sm">
      <div className="tape absolute -top-2 left-8 h-5 w-24 -rotate-3 rounded-sm" aria-hidden />
      <h1 className="font-hand text-2xl font-bold">这本手帐的主人是…</h1>
      <p className="mt-1 text-sm text-[var(--dim)]">第一次打开，先写下你的名字和一句话，之后随时能改。</p>
      <div className="mt-4 grid gap-3">
        <label className="grid gap-1 text-sm">昵称
          <input aria-label="昵称" {...FIELDS.saveProfile.nickname} value={nickname} onChange={(e) => setNickname(e.target.value)}
            placeholder="比如：小满" className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2" />
        </label>
        <label className="grid gap-1 text-sm">座右铭 / 本月目标
          <input aria-label="座右铭" {...FIELDS.saveProfile.motto} value={motto} onChange={(e) => setMotto(e.target.value)}
            placeholder="比如：截稿前绝不熬夜" className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2" />
        </label>
        {err && <p role="alert" className="text-sm text-[var(--accent)]">{err}</p>}
        <button type="button" disabled={save.isPending} onClick={() => save.mutate()}
          className="rounded-full bg-[var(--accent)] py-2.5 font-medium text-[var(--on-accent)]">写进手帐扉页</button>
      </div>
    </section>
  );
}

function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 mt-6 flex items-center justify-between gap-2">
      <h2 className="font-hand text-xl font-bold">{children}</h2>
      {right}
    </div>
  );
}

function ExampleTag() {
  return <span className="ml-1 rounded border border-[var(--mustard)] px-1 text-[11px] text-[var(--mustard)]">示例</span>;
}

function Today({ data, go, invalidate }: { data: State; go: (t: Tab) => void; invalidate: () => void }) {
  const now = new Date();
  const today = todayKey();
  const todays = data.events.filter((e) => e.date === today);
  const upcoming = data.events.filter((e) => e.date > today && !e.done).slice(0, 4);
  const diaryToday = data.diary.find((d) => d.date === today);
  const activeComics = data.comics.filter((c) => c.stage !== "发布");
  const toggle = useMutation({ mutationFn: (e: Ev) => api.toggleEvent({ id: e.id, done: !e.done }), onSuccess: invalidate });

  return (
    <div>
      <section className="paper-grid relative rounded-[var(--radius)] border border-[var(--border)] p-5 shadow-sm">
        <div className="tape absolute -top-2 right-10 h-5 w-20 rotate-2 rounded-sm" aria-hidden />
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-[var(--dim)]">{now.getFullYear()} 年 {now.getMonth() + 1} 月</p>
            <p className="font-hand text-6xl font-bold leading-none">{now.getDate()}</p>
            <p className="mt-1 text-sm">星期{["日", "一", "二", "三", "四", "五", "六"][now.getDay()]}</p>
          </div>
          <div className="stamp px-2 py-1 text-center text-xs font-bold leading-tight">
            今日<br />{todays.filter((e) => e.done).length}/{todays.length} 完成
          </div>
        </div>
        {data.profile.nickname && (
          <p className="mt-3 text-sm text-[var(--dim)]">
            {data.profile.nickname} 的手帐{data.profile.motto ? ` · 「${data.profile.motto}」` : ""}
          </p>
        )}
        <div className="mt-4 border-t border-dashed border-[var(--border)] pt-3">
          {todays.length === 0 ? (
            <p className="text-sm text-[var(--dim)]">今天还没排日程，去日历里贴一张吧。</p>
          ) : todays.map((e) => (
            <label key={e.id} className="flex items-center gap-2 py-1.5 text-[15px]">
              <input type="checkbox" checked={e.done} onChange={() => toggle.mutate(e)} aria-label={`完成 ${e.title}`} className="h-5 w-5 accent-[var(--accent)]" />
              <span className={e.done ? "text-[var(--dim)] line-through" : ""}>
                {e.time && <span className="mr-1 text-sm text-[var(--dim)]">{e.time}</span>}{e.title}
                {e.isExample && <ExampleTag />}
              </span>
            </label>
          ))}
        </div>
        <button type="button" onClick={() => go("diary")} className="mt-3 w-full rounded-full border border-[var(--indigo)] py-2 text-sm font-medium text-[var(--indigo)]">
          {diaryToday ? "今天的日记已写好，点开看看" : "写今天的日记"}
        </button>
      </section>

      <SectionTitle>接下来</SectionTitle>
      {upcoming.length === 0 ? <p className="text-sm text-[var(--dim)]">近期没有安排。</p> : (
        <ul className="grid gap-2">
          {upcoming.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2 rounded-[var(--radius)] bg-[var(--surface)] px-3 py-2.5 shadow-sm">
              <span className="text-[15px]"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: KIND_COLOR[e.kind] ?? "var(--dim)" }} />{e.title}{e.isExample && <ExampleTag />}</span>
              <span className="shrink-0 text-sm text-[var(--dim)]">{fmtDate(e.date)} · {countdownLabel(e.date)}</span>
            </li>
          ))}
        </ul>
      )}

      <SectionTitle right={<button type="button" onClick={() => go("comics")} className="text-sm text-[var(--indigo)]">全部漫画 →</button>}>漫画进度</SectionTitle>
      {activeComics.length === 0 ? <p className="text-sm text-[var(--dim)]">没有进行中的漫画。</p> : (
        <div className="grid gap-2">{activeComics.slice(0, 3).map((c) => <ComicBar key={c.id} comic={c} />)}</div>
      )}

      <SectionTitle right={<button type="button" onClick={() => go("cos")} className="text-sm text-[var(--indigo)]">全部道具 →</button>}>道具制作</SectionTitle>
      {data.projects.length === 0 ? <p className="text-sm text-[var(--dim)]">还没有道具项目。</p> : (
        <div className="grid gap-2">{data.projects.slice(0, 3).map((p) => <ProjectBar key={p.id} project={p} />)}</div>
      )}
    </div>
  );
}

function Bar({ pct, color }: { pct: number; color: string }) {
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-[var(--grid)]" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: color }} />
    </div>
  );
}

function ComicBar({ comic }: { comic: Comic }) {
  const pct = comic.totalPages > 0 ? (comic.donePages / comic.totalPages) * 100 : 0;
  return (
    <div className="rounded-[var(--radius)] bg-[var(--surface)] p-3 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <p className="font-medium">{comic.title}{comic.isExample && <ExampleTag />}</p>
        <p className="text-sm text-[var(--dim)]">{comic.chapter} · {comic.stage} · {comic.donePages}/{comic.totalPages} 页{comic.deadline ? ` · 截稿 ${countdownLabel(comic.deadline)}` : ""}</p>
      </div>
      <div className="mt-2"><Bar pct={pct} color="var(--indigo)" /></div>
    </div>
  );
}

function projectStats(p: Project) {
  const total = p.steps.length;
  const done = p.steps.filter((s) => s.done).length;
  const est = p.steps.reduce((a, s) => a + s.estHours, 0);
  const actual = p.steps.reduce((a, s) => a + s.actualHours, 0);
  const remainEst = p.steps.filter((s) => !s.done).reduce((a, s) => a + s.estHours, 0);
  return { total, done, est, actual, remainEst, pct: total ? (done / total) * 100 : 0 };
}

function ProjectBar({ project }: { project: Project }) {
  const s = projectStats(project);
  return (
    <div className="rounded-[var(--radius)] bg-[var(--surface)] p-3 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <p className="font-medium">{project.title}{project.isExample && <ExampleTag />}</p>
        <p className="text-sm text-[var(--dim)]">工序 {s.done}/{s.total}{project.deadline ? ` · ${countdownLabel(project.deadline)}` : ""}</p>
      </div>
      <div className="mt-2"><Bar pct={s.pct} color="var(--teal)" /></div>
    </div>
  );
}

function CalendarTab({ data, invalidate }: { data: State; invalidate: () => void }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState(todayKey());
  const [showForm, setShowForm] = useState(false);

  const cells = useMemo(() => {
    const first = new Date(ym.y, ym.m, 1);
    const start = new Date(ym.y, ym.m, 1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      return { key: toKey(d), day: d.getDate(), inMonth: d.getMonth() === ym.m };
    });
  }, [ym]);

  const byDate = useMemo(() => {
    const map = new Map<string, Ev[]>();
    for (const e of data.events) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [data.events]);

  const dayEvents = byDate.get(selected) ?? [];
  const toggle = useMutation({ mutationFn: (e: Ev) => api.toggleEvent({ id: e.id, done: !e.done }), onSuccess: invalidate });
  const del = useMutation({ mutationFn: (id: number) => api.deleteEvent({ id }), onSuccess: invalidate });
  const move = (delta: number) => setYm(({ y, m }) => { const d = new Date(y, m + delta, 1); return { y: d.getFullYear(), m: d.getMonth() }; });

  return (
    <div>
      <section className="paper-grid rounded-[var(--radius)] border border-[var(--border)] p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <button type="button" aria-label="上个月" onClick={() => move(-1)} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1">‹</button>
          <h2 className="font-hand text-xl font-bold">{ym.y} 年 {ym.m + 1} 月</h2>
          <button type="button" aria-label="下个月" onClick={() => move(1)} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1">›</button>
        </div>
        <div className="grid grid-cols-7 text-center text-xs text-[var(--dim)]">
          {["日", "一", "二", "三", "四", "五", "六"].map((w) => <div key={w} className="py-1">周{w}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((c) => {
            const evs = byDate.get(c.key) ?? [];
            const isToday = c.key === todayKey();
            const isSel = c.key === selected;
            return (
              <button key={c.key} type="button" aria-label={`${fmtDate(c.key)}${evs.length ? `，${evs.length} 条记录` : ""}`}
                aria-pressed={isSel} onClick={() => setSelected(c.key)}
                className={`flex min-h-14 flex-col items-center rounded-lg py-1 ${isSel ? "bg-[var(--surface)] shadow ring-1 ring-[var(--accent)]" : ""} ${c.inMonth ? "" : "opacity-35"}`}>
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-sm ${isToday ? "bg-[var(--accent)] font-bold text-[var(--on-accent)]" : ""}`}>{c.day}</span>
                <span className="mt-0.5 flex gap-0.5">
                  {evs.slice(0, 3).map((e) => <span key={e.id} className="h-1.5 w-1.5 rounded-full" style={{ background: KIND_COLOR[e.kind] ?? "var(--dim)" }} />)}
                </span>
                {evs[0] && <span className="mt-0.5 w-full truncate px-0.5 text-[10px] leading-tight text-[var(--dim)]">{evs[0].title.replace(/^示例：/, "")}</span>}
              </button>
            );
          })}
        </div>
      </section>

      <SectionTitle right={
        <button type="button" onClick={() => setShowForm((v) => !v)} className="rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-medium text-[var(--on-accent)]">
          {showForm ? "收起" : "＋ 贴一张"}
        </button>
      }>{fmtDate(selected)}</SectionTitle>

      {showForm && <EventForm date={selected} onDone={() => { setShowForm(false); invalidate(); }} />}

      {dayEvents.length === 0 ? <p className="text-sm text-[var(--dim)]">这天是空白页，点「贴一张」记点什么。</p> : (
        <ul className="grid gap-2">
          {dayEvents.map((e) => (
            <li key={e.id} className="rounded-[var(--radius)] bg-[var(--surface)] p-3 shadow-sm">
              <div className="flex items-start gap-2">
                <input type="checkbox" checked={e.done} onChange={() => toggle.mutate(e)} aria-label={`完成 ${e.title}`} className="mt-1 h-5 w-5 shrink-0 accent-[var(--accent)]" />
                <div className="min-w-0 flex-1">
                  <p className={e.done ? "text-[var(--dim)] line-through" : "font-medium"}>
                    <span className="mr-1.5 rounded px-1.5 py-0.5 text-xs text-white" style={{ background: KIND_COLOR[e.kind] ?? "var(--dim)" }}>{e.kind}</span>
                    {e.time && <span className="mr-1 text-sm text-[var(--dim)]">{e.time}</span>}{e.title}{e.isExample && <ExampleTag />}
                  </p>
                  {e.note && <p className="mt-1 text-sm text-[var(--dim)]">{e.note}</p>}
                  {e.photoUrl && <img src={e.photoUrl} alt={e.title} className="mt-2 max-h-56 w-full rounded-lg object-cover" />}
                </div>
                <button type="button" aria-label={`删除 ${e.title}`} onClick={() => del.mutate(e.id)} className="shrink-0 px-2 text-[var(--dim)]">✕</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EventForm({ date, onDone }: { date: string; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number]>("日程");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<{ dataBase64: string; mimeType: string } | null>(null);
  const [preview, setPreview] = useState("");
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const add = useMutation({
    mutationFn: () => api.addEvent({ date, time, title: title.trim(), kind, note: note.trim(), photo }),
    onSuccess: onDone,
    onError: () => setErr("保存失败，再试一次。"),
  });

  return (
    <form className="mb-4 grid gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
      onSubmit={(ev) => { ev.preventDefault(); if (!title.trim()) { setErr("先写个标题吧。"); return; } setErr(""); add.mutate(); }}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="记录类型">
        {KINDS.map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
            className={`rounded-full px-3 py-1 text-sm ${kind === k ? "text-white" : "border border-[var(--border)]"}`}
            style={kind === k ? { background: KIND_COLOR[k] } : undefined}>{k}</button>
        ))}
      </div>
      <label className="grid gap-1 text-sm">标题
        <input aria-label="标题" {...FIELDS.addEvent.title} value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === "照片" ? "比如：外拍踩点，河边台阶" : "比如：画线稿 4 页"}
          className="rounded-lg border border-[var(--border)] bg-[var(--paper)] px-3 py-2" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm">时间（可空）
          <input aria-label="时间" type="time" value={time} onChange={(e) => setTime(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--paper)] px-3 py-2" />
        </label>
        <div className="grid gap-1 text-sm"><span>照片（可空）</span>
          <button type="button" onClick={() => fileRef.current?.click()} className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--paper)] px-3 py-2">
            {photo ? "已选照片，换一张" : "选一张照片贴上"}
          </button>
          <input ref={fileRef} type="file" accept="image/*" aria-label="选择照片" className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setPreview(URL.createObjectURL(f));
              const r = await fileToBase64(f);
              setPhoto({ dataBase64: r.dataBase64, mimeType: r.mimeType });
              if (kind === "日程") setKind("照片");
            }} />
        </div>
      </div>
      {preview && <img src={preview} alt="待贴上的照片预览" className="max-h-48 w-full rounded-lg object-cover" />}
      <label className="grid gap-1 text-sm">备注
        <textarea aria-label="备注" {...FIELDS.addEvent.note} value={note} onChange={(e) => setNote(e.target.value)} rows={2}
          className="rounded-lg border border-[var(--border)] bg-[var(--paper)] px-3 py-2" />
      </label>
      {err && <p role="alert" className="text-sm text-[var(--accent)]">{err}</p>}
      <button type="submit" disabled={add.isPending} className="rounded-full bg-[var(--accent)] py-2.5 font-medium text-[var(--on-accent)]">贴进 {fmtDate(date)}</button>
    </form>
  );
}

function DiaryTab({ data, invalidate }: { data: State; invalidate: () => void }) {
  const [date, setDate] = useState(todayKey());
  const entry = data.diary.find((d) => d.date === date);
  const streak = useMemo(() => {
    const set = new Set(data.diary.filter((d) => !d.isExample).map((d) => d.date));
    let n = 0;
    const d = new Date();
    if (!set.has(toKey(d))) d.setDate(d.getDate() - 1);
    while (set.has(toKey(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }, [data.diary]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-hand text-xl font-bold">每日日记</h2>
        {streak > 0 && <span className="stamp px-2 py-0.5 text-xs font-bold">连续写了 {streak} 天</span>}
      </div>
      <label className="mt-3 grid max-w-52 gap-1 text-sm">选一天
        <input aria-label="日记日期" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2" />
      </label>
      <DiaryForm key={date + (entry?.id ?? 0)} date={date} entry={entry} invalidate={invalidate} />

      <SectionTitle>翻旧页</SectionTitle>
      {data.diary.length === 0 ? <p className="text-sm text-[var(--dim)]">还没有日记，从今天开始写第一页。</p> : (
        <ul className="grid gap-2">
          {[...data.diary].reverse().map((d) => (
            <li key={d.id}>
              <button type="button" onClick={() => setDate(d.date)} className="w-full rounded-[var(--radius)] bg-[var(--surface)] p-3 text-left shadow-sm">
                <p className="text-sm text-[var(--dim)]">{fmtDate(d.date)}{d.weather ? ` · ${d.weather}` : ""}{d.mood ? ` · 心情：${d.mood}` : ""}{d.isExample && <ExampleTag />}</p>
                <p className="mt-0.5 font-medium">{d.title || "（无标题）"}</p>
                <p className="mt-0.5 line-clamp-2 text-sm text-[var(--dim)]">{d.body}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DiaryForm({ date, entry, invalidate }: { date: string; entry?: State["diary"][number]; invalidate: () => void }) {
  const [mood, setMood] = useState(entry?.mood ?? "");
  const [weather, setWeather] = useState(entry?.weather ?? "");
  const [title, setTitle] = useState(entry?.title ?? "");
  const [body, setBody] = useState(entry?.body ?? "");
  const [msg, setMsg] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveDiary({ date, mood, weather: weather.trim(), title: title.trim(), body: body.trim() }),
    onSuccess: () => { setMsg("已写进手帐 ✓"); invalidate(); },
    onError: () => setMsg("保存失败，再试一次。"),
  });
  const del = useMutation({ mutationFn: () => api.deleteDiary({ id: entry?.id ?? 0 }), onSuccess: invalidate });

  return (
    <form className="paper-grid mt-3 grid gap-3 rounded-[var(--radius)] border border-[var(--border)] p-4 shadow-sm"
      onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <p className="font-hand text-lg font-bold">{fmtDate(date)}{entry?.isExample && <ExampleTag />}</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="心情">
        {MOODS.map((m) => (
          <button key={m} type="button" aria-pressed={mood === m} onClick={() => setMood(mood === m ? "" : m)}
            className={`rounded-full px-3 py-1 text-sm ${mood === m ? "bg-[var(--mustard)] font-medium text-white" : "border border-[var(--border)] bg-[var(--surface)]"}`}>{m}</button>
        ))}
      </div>
      <div className="grid grid-cols-[1fr_2fr] gap-3">
        <label className="grid gap-1 text-sm">天气
          <input aria-label="天气" {...FIELDS.saveDiary.weather} value={weather} onChange={(e) => setWeather(e.target.value)} placeholder="晴 / 雨"
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2" />
        </label>
        <label className="grid gap-1 text-sm">标题
          <input aria-label="日记标题" {...FIELDS.saveDiary.title} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="给今天起个名字"
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2" />
        </label>
      </div>
      <label className="grid gap-1 text-sm">正文
        <textarea aria-label="日记正文" {...FIELDS.saveDiary.body} value={body} onChange={(e) => setBody(e.target.value)} rows={7}
          placeholder="今天画了什么、做了什么、想到什么…"
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 leading-7" />
      </label>
      {msg && <p role="status" className="text-sm text-[var(--teal)]">{msg}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={save.isPending} className="flex-1 rounded-full bg-[var(--accent)] py-2.5 font-medium text-[var(--on-accent)]">保存这一页</button>
        {entry && <button type="button" onClick={() => del.mutate()} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4">撕掉</button>}
      </div>
    </form>
  );
}

function ComicsTab({ data, invalidate }: { data: State; invalidate: () => void }) {
  const [editing, setEditing] = useState<Comic | "new" | null>(null);
  const bump = useMutation({
    mutationFn: (c: Comic & { delta: number }) => api.saveComic({
      id: c.id, title: c.title, chapter: c.chapter, totalPages: c.totalPages,
      donePages: Math.max(0, Math.min(c.totalPages || 9999, c.donePages + c.delta)),
      stage: (STAGES as readonly string[]).includes(c.stage) ? (c.stage as (typeof STAGES)[number]) : "分镜",
      deadline: c.deadline, note: c.note,
    }),
    onSuccess: invalidate,
  });
  const del = useMutation({ mutationFn: (id: number) => api.deleteComic({ id }), onSuccess: invalidate });

  return (
    <div>
      <SectionTitle right={
        <button type="button" onClick={() => setEditing(editing === "new" ? null : "new")} className="rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-medium text-[var(--on-accent)]">＋ 新漫画</button>
      }>漫画连载进度</SectionTitle>
      {editing && <ComicForm comic={editing === "new" ? undefined : editing} onDone={() => { setEditing(null); invalidate(); }} />}
      {data.comics.length === 0 && !editing && <p className="text-sm text-[var(--dim)]">还没有漫画，点「新漫画」开一本连载。</p>}
      <div className="grid gap-3">
        {data.comics.map((c) => {
          const pct = c.totalPages > 0 ? (c.donePages / c.totalPages) * 100 : 0;
          const stageIdx = STAGES.indexOf(c.stage as (typeof STAGES)[number]);
          return (
            <article key={c.id} className="relative rounded-[var(--radius)] bg-[var(--surface)] p-4 shadow-sm">
              <div className="tape absolute -top-2 left-6 h-4 w-16 -rotate-2 rounded-sm" aria-hidden />
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-hand text-lg font-bold">{c.title}{c.isExample && <ExampleTag />}</h3>
                  <p className="text-sm text-[var(--dim)]">{c.chapter || "未分话"}{c.deadline ? ` · 截稿 ${fmtDate(c.deadline)}（${countdownLabel(c.deadline)}）` : ""}</p>
                </div>
                <span className="stamp shrink-0 px-2 py-0.5 text-xs font-bold">{c.stage}</span>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button type="button" aria-label={`${c.title} 少一页`} onClick={() => bump.mutate({ ...c, delta: -1 })} className="h-9 w-9 rounded-full border border-[var(--border)]">−</button>
                <div className="flex-1"><Bar pct={pct} color="var(--indigo)" /></div>
                <button type="button" aria-label={`${c.title} 多完成一页`} onClick={() => bump.mutate({ ...c, delta: 1 })} className="h-9 w-9 rounded-full bg-[var(--indigo)] font-bold text-white">＋</button>
              </div>
              <p className="mt-1.5 text-center text-sm text-[var(--dim)]">{c.donePages} / {c.totalPages} 页 · {Math.round(pct)}%</p>
              <ol className="mt-2 flex flex-wrap gap-1" aria-label="制作阶段">
                {STAGES.map((s, i) => (
                  <li key={s} className={`rounded-full px-2 py-0.5 text-xs ${i < stageIdx ? "bg-[var(--grid)] text-[var(--dim)]" : i === stageIdx ? "bg-[var(--indigo)] font-medium text-white" : "border border-[var(--border)] text-[var(--dim)]"}`}>{s}</li>
                ))}
              </ol>
              {c.note && <p className="mt-2 text-sm text-[var(--dim)]">批注：{c.note}</p>}
              <div className="mt-3 flex gap-2 text-sm">
                <button type="button" onClick={() => setEditing(c)} className="rounded-full border border-[var(--border)] px-4 py-1.5">编辑</button>
                <button type="button" onClick={() => del.mutate(c.id)} className="rounded-full border border-[var(--border)] px-4 py-1.5 text-[var(--dim)]">删除</button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function ComicForm({ comic, onDone }: { comic?: Comic; onDone: () => void }) {
  const [title, setTitle] = useState(comic?.title ?? "");
  const [chapter, setChapter] = useState(comic?.chapter ?? "");
  const [total, setTotal] = useState(String(comic?.totalPages ?? 24));
  const [done, setDone] = useState(String(comic?.donePages ?? 0));
  const [stage, setStage] = useState<(typeof STAGES)[number]>(
    (STAGES as readonly string[]).includes(comic?.stage ?? "") ? (comic?.stage as (typeof STAGES)[number]) : "分镜");
  const [deadline, setDeadline] = useState(comic?.deadline ?? "");
  const [note, setNote] = useState(comic?.note ?? "");
  const [err, setErr] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveComic({
      id: comic?.id ?? null, title: title.trim(), chapter: chapter.trim(),
      totalPages: Number(total) || 0, donePages: Number(done) || 0, stage, deadline, note: note.trim(),
    }),
    onSuccess: onDone, onError: () => setErr("保存失败，检查一下填写。"),
  });
  const inputCls = "rounded-lg border border-[var(--border)] bg-[var(--paper)] px-3 py-2";
  return (
    <form className="mb-4 grid gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
      onSubmit={(e) => { e.preventDefault(); if (!title.trim()) { setErr("先写漫画名。"); return; } save.mutate(); }}>
      <label className="grid gap-1 text-sm">漫画名
        <input aria-label="漫画名" {...FIELDS.saveComic.title} value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} /></label>
      <div className="grid grid-cols-3 gap-3">
        <label className="grid gap-1 text-sm">话数
          <input aria-label="话数" {...FIELDS.saveComic.chapter} value={chapter} onChange={(e) => setChapter(e.target.value)} placeholder="第 1 话" className={inputCls} /></label>
        <label className="grid gap-1 text-sm">总页数
          <input aria-label="总页数" {...FIELDS.saveComic.totalPages} type="number" value={total} onChange={(e) => setTotal(e.target.value)} className={inputCls} /></label>
        <label className="grid gap-1 text-sm">已完成
          <input aria-label="已完成页数" {...FIELDS.saveComic.donePages} type="number" value={done} onChange={(e) => setDone(e.target.value)} className={inputCls} /></label>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="阶段">
        {STAGES.map((s) => (
          <button key={s} type="button" aria-pressed={stage === s} onClick={() => setStage(s)}
            className={`rounded-full px-3 py-1 text-sm ${stage === s ? "bg-[var(--indigo)] font-medium text-white" : "border border-[var(--border)]"}`}>{s}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm">截稿日（可空）
          <input aria-label="截稿日" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={inputCls} /></label>
        <label className="grid gap-1 text-sm">批注
          <input aria-label="批注" {...FIELDS.saveComic.note} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} /></label>
      </div>
      {err && <p role="alert" className="text-sm text-[var(--accent)]">{err}</p>}
      <button type="submit" disabled={save.isPending} className="rounded-full bg-[var(--accent)] py-2.5 font-medium text-[var(--on-accent)]">保存进度</button>
    </form>
  );
}

function CosTab({ data, invalidate }: { data: State; invalidate: () => void }) {
  const [showForm, setShowForm] = useState(false);
  return (
    <div>
      <SectionTitle right={
        <button type="button" onClick={() => setShowForm((v) => !v)} className="rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-medium text-[var(--on-accent)]">＋ 新道具</button>
      }>cos 道具制作</SectionTitle>
      {showForm && <ProjectForm onDone={() => { setShowForm(false); invalidate(); }} />}
      {data.projects.length === 0 && !showForm && <p className="text-sm text-[var(--dim)]">还没有道具项目，点「新道具」开工。</p>}
      <div className="grid gap-4">
        {data.projects.map((p) => <ProjectCard key={p.id} project={p} invalidate={invalidate} />)}
      </div>
    </div>
  );
}

function ProjectForm({ onDone }: { onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [characterName, setCharacterName] = useState("");
  const [eventName, setEventName] = useState("");
  const [deadline, setDeadline] = useState("");
  const [err, setErr] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveProject({ id: null, title: title.trim(), characterName: characterName.trim(), eventName: eventName.trim(), deadline }),
    onSuccess: onDone, onError: () => setErr("保存失败，再试一次。"),
  });
  const inputCls = "rounded-lg border border-[var(--border)] bg-[var(--paper)] px-3 py-2";
  return (
    <form className="mb-4 grid gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
      onSubmit={(e) => { e.preventDefault(); if (!title.trim()) { setErr("先写道具名。"); return; } save.mutate(); }}>
      <label className="grid gap-1 text-sm">道具名
        <input aria-label="道具名" {...FIELDS.saveProject.title} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="比如：魔法杖 / 铠甲肩甲" className={inputCls} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm">角色
          <input aria-label="角色" {...FIELDS.saveProject.characterName} value={characterName} onChange={(e) => setCharacterName(e.target.value)} className={inputCls} /></label>
        <label className="grid gap-1 text-sm">活动 / 漫展
          <input aria-label="活动" {...FIELDS.saveProject.eventName} value={eventName} onChange={(e) => setEventName(e.target.value)} className={inputCls} /></label>
      </div>
      <label className="grid gap-1 text-sm">截止日（活动当天）
        <input aria-label="截止日" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={inputCls} /></label>
      {err && <p role="alert" className="text-sm text-[var(--accent)]">{err}</p>}
      <button type="submit" disabled={save.isPending} className="rounded-full bg-[var(--accent)] py-2.5 font-medium text-[var(--on-accent)]">开工</button>
    </form>
  );
}

function ProjectCard({ project, invalidate }: { project: Project; invalidate: () => void }) {
  const s = projectStats(project);
  const [stepName, setStepName] = useState("");
  const [stepHours, setStepHours] = useState("");
  const [err, setErr] = useState("");
  const toggle = useMutation({
    mutationFn: (step: Project["steps"][number]) => api.updateStep({ id: step.id, done: !step.done }),
    onSuccess: invalidate,
  });
  const setActual = useMutation({
    mutationFn: (v: { id: number; hours: number }) => api.updateStep({ id: v.id, actualHours: v.hours }),
    onSuccess: invalidate,
  });
  const delStep = useMutation({ mutationFn: (id: number) => api.deleteStep({ id }), onSuccess: invalidate });
  const delProject = useMutation({ mutationFn: () => api.deleteProject({ id: project.id }), onSuccess: invalidate });
  const addStep = useMutation({
    mutationFn: () => api.addStep({ projectId: project.id, name: stepName.trim(), estHours: Number(stepHours) || 0 }),
    onSuccess: () => { setStepName(""); setStepHours(""); setErr(""); invalidate(); },
    onError: () => setErr("添加失败，再试一次。"),
  });
  const d = daysUntil(project.deadline);

  return (
    <article className="relative rounded-[var(--radius)] bg-[var(--surface)] p-4 shadow-sm">
      <div className="tape absolute -top-2 right-8 h-4 w-16 rotate-2 rounded-sm" aria-hidden />
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-hand text-lg font-bold">{project.title}{project.isExample && <ExampleTag />}</h3>
          <p className="text-sm text-[var(--dim)]">
            {[project.characterName, project.eventName].filter(Boolean).join(" · ")}
            {project.deadline ? `${project.characterName || project.eventName ? " · " : ""}${fmtDate(project.deadline)}` : ""}
          </p>
        </div>
        {project.deadline && (
          <span className={`stamp shrink-0 px-2 py-0.5 text-xs font-bold ${d !== null && d < 0 ? "opacity-60" : ""}`}>{countdownLabel(project.deadline)}</span>
        )}
      </div>

      <div className="mt-3"><Bar pct={s.pct} color="var(--teal)" /></div>
      <p className="mt-1.5 text-sm text-[var(--dim)]">
        工序 {s.done}/{s.total} · {Math.round(s.pct)}% · 已花 {s.actual} 小时 / 预计共 {s.est} 小时
        {s.remainEst > 0 ? ` · 还剩约 ${s.remainEst} 小时活` : ""}
        {d !== null && d > 0 && s.remainEst > 0 ? ` · 每天约 ${(s.remainEst / d).toFixed(1)} 小时` : ""}
      </p>

      <ul className="mt-3 grid gap-1">
        {project.steps.map((step, i) => (
          <li key={step.id} className="flex items-center gap-2 rounded-lg px-1 py-1.5">
            <input type="checkbox" checked={step.done} onChange={() => toggle.mutate(step)}
              aria-label={`完成工序 ${step.name}`} className="h-5 w-5 shrink-0 accent-[var(--teal)]" />
            <span className={`min-w-0 flex-1 text-[15px] ${step.done ? "text-[var(--dim)] line-through" : ""}`}>
              <span className="mr-1 text-sm text-[var(--dim)]">{i + 1}.</span>{step.name}
            </span>
            <span className="shrink-0 text-xs text-[var(--dim)]">预计 {step.estHours}h</span>
            <label className="flex shrink-0 items-center gap-1 text-xs text-[var(--dim)]">实际
              <input aria-label={`${step.name} 实际工时`} {...FIELDS.updateStep.actualHours} type="number"
                defaultValue={step.actualHours || ""} placeholder="0"
                onBlur={(e) => { const v = Number(e.target.value) || 0; if (v !== step.actualHours) setActual.mutate({ id: step.id, hours: v }); }}
                className="w-16 rounded border border-[var(--border)] bg-[var(--paper)] px-1.5 py-1 text-sm" />h
            </label>
            <button type="button" aria-label={`删除工序 ${step.name}`} onClick={() => delStep.mutate(step.id)} className="shrink-0 px-1.5 text-[var(--dim)]">✕</button>
          </li>
        ))}
        {project.steps.length === 0 && <li className="text-sm text-[var(--dim)]">还没有工序，在下面加第一道。</li>}
      </ul>

      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!stepName.trim()) { setErr("先写工序名。"); return; }
        addStep.mutate();
      }}>
        <input aria-label="新工序名" {...FIELDS.addStep.name} value={stepName} onChange={(e) => setStepName(e.target.value)}
          placeholder="新工序，比如：打磨封边" className="min-w-40 flex-1 rounded-lg border border-[var(--border)] bg-[var(--paper)] px-3 py-2" />
        <input aria-label="预计工时" {...FIELDS.addStep.estHours} type="number" value={stepHours}
          onChange={(e) => setStepHours(e.target.value)} placeholder="预计h"
          className="w-24 rounded-lg border border-[var(--border)] bg-[var(--paper)] px-3 py-2" />
        <button type="submit" disabled={addStep.isPending} className="rounded-full bg-[var(--teal)] px-4 py-2 font-medium text-white">加工序</button>
      </form>
      {err && <p role="alert" className="mt-1 text-sm text-[var(--accent)]">{err}</p>}
      <button type="button" onClick={() => delProject.mutate()} className="mt-3 text-sm text-[var(--dim)] underline">删除这个项目</button>
    </article>
  );
}
