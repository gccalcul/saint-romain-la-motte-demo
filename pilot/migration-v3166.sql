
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
