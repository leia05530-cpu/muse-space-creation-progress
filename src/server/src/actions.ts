import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为年-月-日");
const ok = z.object({ ok: z.literal(true) });

function todayPlus(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

async function ensureSeed(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.profile);
  if (existing.length > 0) return;
  await db.insert(schema.profile).values({ id: 1, nickname: "", motto: "", onboarded: 0 });
  // 示例数据（带「示例」标记，可一键清空）
  await db.insert(schema.events).values([
    { date: todayPlus(0), time: "20:00", title: "示例：画漫画第 3 话线稿", kind: "日程", note: "目标完成 4 页", isExample: 1 },
    { date: todayPlus(2), time: "14:00", title: "示例：去布料市场买 EVA 板", kind: "日程", note: "带上尺寸清单", isExample: 1 },
    { date: todayPlus(6), time: "", title: "示例：漫画截稿日", kind: "截稿", note: "", isExample: 1 },
    { date: todayPlus(-1), time: "", title: "示例：外拍踩点照片记录", kind: "照片", note: "河边台阶光线很好，适合黄昏场", isExample: 1 },
  ]);
  await db.insert(schema.diary).values([
    { date: todayPlus(-1), mood: "满足", weather: "晴", title: "示例日记", body: "今天把分镜顺完了，道具的底座也切好了。明天继续上色。", isExample: 1 },
  ]);
  await db.insert(schema.comics).values([
    { title: "示例漫画《星尘茶馆》", chapter: "第 3 话", totalPages: 24, donePages: 15, stage: "线稿", deadline: todayPlus(6), note: "第 16 页背景待补", isExample: 1 },
    { title: "示例短篇《雨后站台》", chapter: "短篇", totalPages: 12, donePages: 12, stage: "发布", deadline: "", note: "已发布", isExample: 1 },
  ]);
  const [proj] = await db
    .insert(schema.cosProjects)
    .values({ title: "示例：魔法杖道具", characterName: "示例角色", eventName: "示例漫展", deadline: todayPlus(14), isExample: 1 })
    .returning();
  if (proj) {
    await db.insert(schema.cosSteps).values([
      { projectId: proj.id, name: "画图纸 / 定尺寸", done: 1, estHours: 1, actualHours: 1.5, sort: 1 },
      { projectId: proj.id, name: "EVA 板切割塑形", done: 1, estHours: 3, actualHours: 3, sort: 2 },
      { projectId: proj.id, name: "打磨封边", done: 0, estHours: 2, actualHours: 0, sort: 3 },
      { projectId: proj.id, name: "上色做旧", done: 0, estHours: 4, actualHours: 0, sort: 4 },
      { projectId: proj.id, name: "装灯带与电池", done: 0, estHours: 1.5, actualHours: 0, sort: 5 },
    ]);
  }
}

const eventOut = z.object({
  id: z.number(), date: z.string(), time: z.string(), title: z.string(),
  kind: z.string(), note: z.string(), photoUrl: z.string().nullable(),
  done: z.boolean(), isExample: z.boolean(),
});

export const Actions = {
  getState: defineAction({
    description: "读取手帐全部数据：资料、日历日程、日记、漫画进度与 cos 道具工序。",
    request: z.object({}),
    response: z.object({
      profile: z.object({ nickname: z.string(), motto: z.string(), onboarded: z.boolean() }),
      events: z.array(eventOut),
      diary: z.array(z.object({
        id: z.number(), date: z.string(), mood: z.string(), weather: z.string(),
        title: z.string(), body: z.string(), isExample: z.boolean(),
      })),
      comics: z.array(z.object({
        id: z.number(), title: z.string(), chapter: z.string(),
        totalPages: z.number(), donePages: z.number(), stage: z.string(),
        deadline: z.string(), note: z.string(), isExample: z.boolean(),
      })),
      projects: z.array(z.object({
        id: z.number(), title: z.string(), characterName: z.string(),
        eventName: z.string(), deadline: z.string(), isExample: z.boolean(),
        steps: z.array(z.object({
          id: z.number(), name: z.string(), done: z.boolean(),
          estHours: z.number(), actualHours: z.number(),
        })),
      })),
      hasExamples: z.boolean(),
    }),
    async handler(ctx) {
      await ensureSeed(ctx);
      const db = ctx.db<typeof schema>();
      const [prof] = await db.select().from(schema.profile);
      const evs = await db.select().from(schema.events).orderBy(asc(schema.events.date), asc(schema.events.time));
      const dia = await db.select().from(schema.diary).orderBy(asc(schema.diary.date));
      const com = await db.select().from(schema.comics).orderBy(asc(schema.comics.id));
      const projs = await db.select().from(schema.cosProjects).orderBy(asc(schema.cosProjects.id));
      const steps = await db.select().from(schema.cosSteps).orderBy(asc(schema.cosSteps.sort), asc(schema.cosSteps.id));
      const events = await Promise.all(evs.map(async (e) => ({
        id: e.id, date: e.date, time: e.time, title: e.title, kind: e.kind, note: e.note,
        photoUrl: e.photoBlobKey ? await ctx.blobs.getUrl(e.photoBlobKey).catch(() => null) : null,
        done: e.done === 1, isExample: e.isExample === 1,
      })));
      return {
        profile: { nickname: prof?.nickname ?? "", motto: prof?.motto ?? "", onboarded: prof?.onboarded === 1 },
        events,
        diary: dia.map((d) => ({ id: d.id, date: d.date, mood: d.mood, weather: d.weather, title: d.title, body: d.body, isExample: d.isExample === 1 })),
        comics: com.map((c) => ({ id: c.id, title: c.title, chapter: c.chapter, totalPages: c.totalPages, donePages: c.donePages, stage: c.stage, deadline: c.deadline, note: c.note, isExample: c.isExample === 1 })),
        projects: projs.map((p) => ({
          id: p.id, title: p.title, characterName: p.characterName, eventName: p.eventName,
          deadline: p.deadline, isExample: p.isExample === 1,
          steps: steps.filter((s) => s.projectId === p.id).map((s) => ({ id: s.id, name: s.name, done: s.done === 1, estHours: s.estHours, actualHours: s.actualHours })),
        })),
        hasExamples: evs.some((e) => e.isExample === 1) || dia.some((d) => d.isExample === 1) || com.some((c) => c.isExample === 1) || projs.some((p) => p.isExample === 1),
      };
    },
  }),

  saveProfile: defineAction({
    description: "保存首次自填的昵称与座右铭，并标记已完成引导。",
    request: z.object({ nickname: z.string().trim().max(30), motto: z.string().trim().max(60) }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      await ensureSeed(ctx);
      const db = ctx.db<typeof schema>();
      await db.update(schema.profile).set({ nickname: args.nickname, motto: args.motto, onboarded: 1 }).where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  clearExamples: defineAction({
    description: "清空全部示例数据，保留用户自己填写的内容。",
    request: z.object({}),
    response: ok,
    async handler(ctx): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const exProjs = await db.select().from(schema.cosProjects).where(eq(schema.cosProjects.isExample, 1));
      for (const p of exProjs) await db.delete(schema.cosSteps).where(eq(schema.cosSteps.projectId, p.id));
      await db.delete(schema.cosProjects).where(eq(schema.cosProjects.isExample, 1));
      await db.delete(schema.events).where(eq(schema.events.isExample, 1));
      await db.delete(schema.diary).where(eq(schema.diary.isExample, 1));
      await db.delete(schema.comics).where(eq(schema.comics.isExample, 1));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addEvent: defineAction({
    description: "往日历里加一条日程/截稿/照片记录，可附一张照片。",
    request: z.object({
      date: dateStr, time: z.string().max(10).default(""),
      title: z.string().trim().min(1, "请填写标题").max(80),
      kind: z.enum(["日程", "截稿", "活动", "照片", "纪念"]).default("日程"),
      note: z.string().max(300).default(""),
      photo: z.object({ dataBase64: z.string().max(8_000_000), mimeType: z.string() }).nullable().default(null),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      let photoBlobKey: string | null = null;
      if (args.photo && (args.photo.mimeType === "image/jpeg" || args.photo.mimeType === "image/png" || args.photo.mimeType === "image/webp")) {
        const bin = atob(args.photo.dataBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        photoBlobKey = `event-photo/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        await ctx.blobs.put(photoBlobKey, bytes, { contentType: args.photo.mimeType });
      }
      const [row] = await db.insert(schema.events).values({
        date: args.date, time: args.time, title: args.title, kind: args.kind, note: args.note, photoBlobKey,
      }).returning();
      ctx.invalidateQueries();
      return { id: row?.id ?? 0 };
    },
  }),

  toggleEvent: defineAction({
    description: "勾选或取消一条日程的完成状态。",
    request: z.object({ id: z.number().int(), done: z.boolean() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.update(schema.events).set({ done: args.done ? 1 : 0 }).where(eq(schema.events.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteEvent: defineAction({
    description: "删除一条日历记录。",
    request: z.object({ id: z.number().int() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.events).where(eq(schema.events.id, args.id));
      if (row?.photoBlobKey) await ctx.blobs.delete(row.photoBlobKey).catch(() => undefined);
      await db.delete(schema.events).where(eq(schema.events.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveDiary: defineAction({
    description: "保存某一天的日记（同一天覆盖更新）。",
    request: z.object({
      date: dateStr, mood: z.string().max(20).default(""), weather: z.string().max(20).default(""),
      title: z.string().max(80).default(""), body: z.string().max(5000).default(""),
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.diary).where(eq(schema.diary.date, args.date));
      if (existing) {
        await db.update(schema.diary).set({ mood: args.mood, weather: args.weather, title: args.title, body: args.body, isExample: 0 }).where(eq(schema.diary.id, existing.id));
      } else {
        await db.insert(schema.diary).values({ date: args.date, mood: args.mood, weather: args.weather, title: args.title, body: args.body });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteDiary: defineAction({
    description: "删除某一天的日记。",
    request: z.object({ id: z.number().int() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.diary).where(eq(schema.diary.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveComic: defineAction({
    description: "新增或更新一部漫画的连载进度（页数、阶段、截稿日）。",
    request: z.object({
      id: z.number().int().nullable().default(null),
      title: z.string().trim().min(1, "请填写漫画名").max(80),
      chapter: z.string().max(40).default(""),
      totalPages: z.number().int().min(0).max(9999).default(0),
      donePages: z.number().int().min(0).max(9999).default(0),
      stage: z.enum(["分镜", "草稿", "线稿", "上色", "排版", "发布"]).default("分镜"),
      deadline: z.union([dateStr, z.literal("")]).default(""),
      note: z.string().max(300).default(""),
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const values = { title: args.title, chapter: args.chapter, totalPages: args.totalPages, donePages: Math.min(args.donePages, args.totalPages || args.donePages), stage: args.stage, deadline: args.deadline, note: args.note };
      if (args.id) await db.update(schema.comics).set({ ...values, isExample: 0 }).where(eq(schema.comics.id, args.id));
      else await db.insert(schema.comics).values(values);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteComic: defineAction({
    description: "删除一部漫画的进度记录。",
    request: z.object({ id: z.number().int() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.comics).where(eq(schema.comics.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveProject: defineAction({
    description: "新增或更新一个 cos 道具制作项目。",
    request: z.object({
      id: z.number().int().nullable().default(null),
      title: z.string().trim().min(1, "请填写道具名").max(80),
      characterName: z.string().max(60).default(""),
      eventName: z.string().max(60).default(""),
      deadline: z.union([dateStr, z.literal("")]).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const values = { title: args.title, characterName: args.characterName, eventName: args.eventName, deadline: args.deadline };
      if (args.id) {
        await db.update(schema.cosProjects).set({ ...values, isExample: 0 }).where(eq(schema.cosProjects.id, args.id));
        ctx.invalidateQueries();
        return { id: args.id };
      }
      const [row] = await db.insert(schema.cosProjects).values(values).returning();
      ctx.invalidateQueries();
      return { id: row?.id ?? 0 };
    },
  }),

  deleteProject: defineAction({
    description: "删除一个 cos 道具项目及其全部工序。",
    request: z.object({ id: z.number().int() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.cosSteps).where(eq(schema.cosSteps.projectId, args.id));
      await db.delete(schema.cosProjects).where(eq(schema.cosProjects.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addStep: defineAction({
    description: "给道具项目加一道工序，可填预计工时。",
    request: z.object({
      projectId: z.number().int(),
      name: z.string().trim().min(1, "请填写工序名").max(80),
      estHours: z.number().min(0).max(999).default(0),
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.cosSteps).where(eq(schema.cosSteps.projectId, args.projectId));
      await db.insert(schema.cosSteps).values({ projectId: args.projectId, name: args.name, estHours: args.estHours, sort: existing.length + 1 });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  updateStep: defineAction({
    description: "更新一道工序的完成状态与实际工时。",
    request: z.object({
      id: z.number().int(), done: z.boolean().optional(),
      actualHours: z.number().min(0).max(999).optional(),
      estHours: z.number().min(0).max(999).optional(),
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const patch: { done?: number; actualHours?: number; estHours?: number } = {};
      if (args.done !== undefined) patch.done = args.done ? 1 : 0;
      if (args.actualHours !== undefined) patch.actualHours = args.actualHours;
      if (args.estHours !== undefined) patch.estHours = args.estHours;
      if (Object.keys(patch).length > 0) await db.update(schema.cosSteps).set(patch).where(eq(schema.cosSteps.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteStep: defineAction({
    description: "删除一道工序。",
    request: z.object({ id: z.number().int() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.cosSteps).where(eq(schema.cosSteps.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
