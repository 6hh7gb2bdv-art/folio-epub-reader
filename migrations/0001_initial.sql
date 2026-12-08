-- D1 foundation. User data and book annotations are separate from EPUB file content.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reading_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_key TEXT NOT NULL,
  record_type TEXT NOT NULL CHECK (record_type IN ('like', 'highlight', 'note')),
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, book_key, id)
);
CREATE INDEX IF NOT EXISTS idx_reading_records_user_book ON reading_records(user_id, book_key);
