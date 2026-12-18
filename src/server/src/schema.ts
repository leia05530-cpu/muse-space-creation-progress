import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  nickname: text("nickname").notNull().default(""),
  motto: text("motto").notNull().default(""),
  onboarded: integer("onboarded").notNull().default(0),
});

export const events = sqliteTable("events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(),
  time: text("time").notNull().default(""),
  title: text("title").notNull(),
  kind: text("kind").notNull().default("日程"),
  note: text("note").notNull().default(""),
  photoBlobKey: text("photo_blob_key"),
  done: integer("done").notNull().default(0),
  isExample: integer("is_example").notNull().default(0),
});

export const diary = sqliteTable("diary", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull().unique(),
  mood: text("mood").notNull().default(""),
  weather: text("weather").notNull().default(""),
  title: text("title").notNull().default(""),
  body: text("body").notNull().default(""),
  isExample: integer("is_example").notNull().default(0),
});

export const comics = sqliteTable("comics", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  chapter: text("chapter").notNull().default(""),
  totalPages: integer("total_pages").notNull().default(0),
  donePages: integer("done_pages").notNull().default(0),
  stage: text("stage").notNull().default("分镜"),
  deadline: text("deadline").notNull().default(""),
  note: text("note").notNull().default(""),
  isExample: integer("is_example").notNull().default(0),
});

export const cosProjects = sqliteTable("cos_projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  characterName: text("character_name").notNull().default(""),
  eventName: text("event_name").notNull().default(""),
  deadline: text("deadline").notNull().default(""),
  isExample: integer("is_example").notNull().default(0),
});

export const cosSteps = sqliteTable("cos_steps", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  done: integer("done").notNull().default(0),
  estHours: real("est_hours").notNull().default(0),
  actualHours: real("actual_hours").notNull().default(0),
  sort: integer("sort").notNull().default(0),
});
