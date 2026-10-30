CREATE TABLE IF NOT EXISTS articles (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL CHECK (source IN ('x', 'yahoo')),
    title TEXT NOT NULL,
    publisher TEXT NOT NULL,
    categories TEXT[] NOT NULL,
    summary TEXT NOT NULL,
    published_at TIMESTAMPTZ NOT NULL,
    source_url TEXT NOT NULL UNIQUE,
    image_url TEXT NOT NULL DEFAULT '',
    image_alt TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS articles_published_at_idx ON articles (published_at DESC);
CREATE INDEX IF NOT EXISTS articles_categories_idx ON articles USING GIN (categories);
CREATE INDEX IF NOT EXISTS articles_search_idx
    ON articles USING GIN (to_tsvector('english', title || ' ' || summary || ' ' || publisher));
