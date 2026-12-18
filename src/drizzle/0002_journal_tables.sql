DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE profile (
  id INTEGER PRIMARY KEY,
  nickname TEXT NOT NULL DEFAULT '',
  motto TEXT NOT NULL DEFAULT '',
  onboarded INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  time TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT '日程',
  note TEXT NOT NULL DEFAULT '',
  photo_blob_key TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  is_example INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE diary (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL UNIQUE,
  mood TEXT NOT NULL DEFAULT '',
  weather TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  is_example INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE comics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  chapter TEXT NOT NULL DEFAULT '',
  total_pages INTEGER NOT NULL DEFAULT 0,
  done_pages INTEGER NOT NULL DEFAULT 0,
  stage TEXT NOT NULL DEFAULT '分镜',
  deadline TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  is_example INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE cos_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  character_name TEXT NOT NULL DEFAULT '',
  event_name TEXT NOT NULL DEFAULT '',
  deadline TEXT NOT NULL DEFAULT '',
  is_example INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE cos_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  est_hours REAL NOT NULL DEFAULT 0,
  actual_hours REAL NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0
);
