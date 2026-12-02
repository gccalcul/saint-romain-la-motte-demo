-- SQLite portable : aucune extension propriétaire.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS accounts (
 id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
 display_name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','team','association')),
 association_id TEXT, status TEXT NOT NULL CHECK(status IN ('pending','active','suspended','refused')),
 salt TEXT NOT NULL, password_hash TEXT NOT NULL, iterations INTEGER NOT NULL,
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id),
 expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_account ON sessions(account_id);
CREATE TABLE IF NOT EXISTS login_attempts (
 username TEXT PRIMARY KEY COLLATE NOCASE, window_start INTEGER NOT NULL, attempts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS documents (
 kind TEXT NOT NULL CHECK(kind IN ('pages','news','events','docs','assos','settings','alert')),
 item_id TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
 payload TEXT NOT NULL CHECK(json_valid(payload)), modified_at TEXT NOT NULL, actor TEXT NOT NULL,
 PRIMARY KEY(kind,item_id)
);
CREATE TABLE IF NOT EXISTS revisions (
 kind TEXT NOT NULL, item_id TEXT NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL,
 modified_at TEXT NOT NULL, actor TEXT NOT NULL, PRIMARY KEY(kind,item_id,revision)
);
CREATE TRIGGER IF NOT EXISTS history_insert AFTER INSERT ON documents BEGIN
 INSERT INTO revisions VALUES(NEW.kind,NEW.item_id,NEW.revision,NEW.payload,NEW.modified_at,NEW.actor);
END;
CREATE TRIGGER IF NOT EXISTS history_update AFTER UPDATE ON documents BEGIN
 INSERT INTO revisions VALUES(NEW.kind,NEW.item_id,NEW.revision,NEW.payload,NEW.modified_at,NEW.actor);
END;
CREATE TABLE IF NOT EXISTS proposals (
 id TEXT PRIMARY KEY, author_id TEXT NOT NULL REFERENCES accounts(id), kind TEXT NOT NULL,
 item_id TEXT NOT NULL, base_revision INTEGER NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)),
 status TEXT NOT NULL CHECK(status IN ('draft','pending','published','refused')),
 created_at TEXT NOT NULL, modified_at TEXT NOT NULL, reviewer_id TEXT, reason TEXT
);
CREATE INDEX IF NOT EXISTS proposals_author ON proposals(author_id);
CREATE INDEX IF NOT EXISTS proposals_status ON proposals(status);
CREATE TABLE IF NOT EXISTS audit (
 id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
