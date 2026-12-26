PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  ndr TEXT NOT NULL,
  contact TEXT,
  updated INTEGER NOT NULL,
  due INTEGER,
  summary TEXT NOT NULL,
  record TEXT NOT NULL,
  UNIQUE(scope, ndr)
);
CREATE INDEX IF NOT EXISTS by_desk ON conversations(scope, updated DESC);
CREATE INDEX IF NOT EXISTS jobs ON conversations(due);
CREATE TABLE IF NOT EXISTS limits (scope TEXT PRIMARY KEY, ticks TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS suppressed (contact TEXT PRIMARY KEY);
