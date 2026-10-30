CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE articles
    ADD COLUMN IF NOT EXISTS search_vector tsvector
    GENERATED ALWAYS AS (
        setweight(to_tsvector('english', coalesce(title, '')), 'A')
        || setweight(to_tsvector('english', coalesce(publisher, '')), 'B')
        || setweight(to_tsvector('english', coalesce(summary, '')), 'C')
    ) STORED;

DROP INDEX IF EXISTS articles_search_idx;

CREATE INDEX IF NOT EXISTS articles_search_vector_idx
    ON articles USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS articles_title_trgm_idx
    ON articles USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS articles_publisher_trgm_idx
    ON articles USING GIN (publisher gin_trgm_ops);
CREATE INDEX IF NOT EXISTS articles_summary_trgm_idx
    ON articles USING GIN (summary gin_trgm_ops);
