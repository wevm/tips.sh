CREATE TABLE IF NOT EXISTS pages (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  markdown TEXT NOT NULL,
  html TEXT NOT NULL,
  sources TEXT NOT NULL,
  hash TEXT NOT NULL,
  renderer TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
