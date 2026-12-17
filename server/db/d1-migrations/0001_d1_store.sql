-- Akarino D1 document store. The existing application state is stored as JSON per organization
-- so the production data model can migrate to relational tables without changing the UI/actions.
CREATE TABLE IF NOT EXISTS app_store (
  store_key TEXT PRIMARY KEY,
  revision INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
) STRICT;

CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;

INSERT OR IGNORE INTO schema_meta (key, value) VALUES ('schema_version', '1');
