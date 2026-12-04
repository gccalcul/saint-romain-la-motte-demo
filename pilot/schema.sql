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

-- Publication atomique : une proposition obsolète est refusée sans écraser un changement concurrent.
CREATE TRIGGER IF NOT EXISTS publish_proposal BEFORE UPDATE OF status ON proposals
WHEN NEW.status='published' AND OLD.status='pending' BEGIN
 SELECT CASE WHEN NEW.reviewer_id IS NULL OR NOT EXISTS(
 SELECT 1 FROM accounts WHERE id=NEW.reviewer_id AND role='admin' AND status='active'
 ) THEN RAISE(ABORT,'reviewer_not_authorized') END;
 SELECT CASE WHEN COALESCE((SELECT revision FROM documents WHERE kind=NEW.kind AND item_id=NEW.item_id),0)<>NEW.base_revision
 THEN RAISE(ABORT,'revision_conflict') END;
 INSERT INTO documents(kind,item_id,revision,payload,modified_at,actor)
 VALUES(NEW.kind,NEW.item_id,NEW.base_revision+1,NEW.payload,NEW.modified_at,NEW.reviewer_id)
 ON CONFLICT(kind,item_id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,
 modified_at=excluded.modified_at,actor=excluded.actor;
END;

-- Médiathèque : les objets originaux sont immuables, les droits sont évalués côté serveur.
CREATE TABLE IF NOT EXISTS media (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES accounts(id), object_key TEXT NOT NULL UNIQUE,
 name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL CHECK(size>0), sha256 TEXT NOT NULL,
 created_at TEXT NOT NULL, processing TEXT NOT NULL DEFAULT 'original' CHECK(processing IN ('original','pending','ready','failed'))
);
CREATE INDEX IF NOT EXISTS media_owner ON media(owner_id);

-- Copies de consultation : séparées de l'original, validation explicite du secrétariat.
CREATE TABLE IF NOT EXISTS media_copies (
 media_id TEXT PRIMARY KEY REFERENCES media(id), object_key TEXT NOT NULL UNIQUE,
 size INTEGER NOT NULL CHECK(size>0), sha256 TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('uploading','pending','approved')),
 created_at TEXT NOT NULL, approved_at TEXT, approved_by TEXT REFERENCES accounts(id)
);

-- V3.16.6 : texte intégral privé, versions immuables, index FTS reconstruit par SQLite.
CREATE TABLE IF NOT EXISTS pdf_fulltext (
 id TEXT PRIMARY KEY, media_id TEXT NOT NULL REFERENCES media(id), sha256 TEXT NOT NULL,
 author_id TEXT NOT NULL REFERENCES accounts(id), text TEXT NOT NULL, text_sha256 TEXT NOT NULL,
 pages INTEGER NOT NULL CHECK(pages BETWEEN 1 AND 10000),
 processed INTEGER NOT NULL CHECK(processed BETWEEN 1 AND pages),
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 1048576), created_at TEXT NOT NULL,
 UNIQUE(media_id,sha256,text_sha256,pages,processed)
);
CREATE INDEX IF NOT EXISTS pdf_fulltext_media ON pdf_fulltext(media_id);
CREATE VIRTUAL TABLE IF NOT EXISTS pdf_fulltext_fts USING fts5(text, content='pdf_fulltext', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2');
CREATE TRIGGER IF NOT EXISTS pdf_fulltext_insert AFTER INSERT ON pdf_fulltext BEGIN
 INSERT INTO pdf_fulltext_fts(rowid,text) VALUES(NEW.rowid,NEW.text);
END;
CREATE TRIGGER IF NOT EXISTS pdf_fulltext_delete AFTER DELETE ON pdf_fulltext BEGIN
 INSERT INTO pdf_fulltext_fts(pdf_fulltext_fts,rowid,text) VALUES('delete',OLD.rowid,OLD.text);
END;
CREATE TRIGGER IF NOT EXISTS pdf_fulltext_immutable BEFORE UPDATE ON pdf_fulltext BEGIN
 SELECT RAISE(ABORT,'immutable_pdf_fulltext');
END;
