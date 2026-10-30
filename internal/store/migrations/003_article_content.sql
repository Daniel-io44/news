ALTER TABLE articles
    ADD COLUMN IF NOT EXISTS content TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS articles_content_trgm_idx
    ON articles USING GIN (content gin_trgm_ops);
