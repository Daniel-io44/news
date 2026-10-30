# Architecture

## Boundaries

- `src/app` composes the React application and resolves the lightweight article URL.
- `src/features/articles` owns article data types, API decoding, query state, and article UI.
- `src/features/news` owns the collection landing page and its presentation.
- `src/shared` contains cross-feature UI, theme state, and date formatting.
- `cmd/server` is the Go composition root.
- `internal/api` owns HTTP routing, input validation, response encoding, and middleware.
- `internal/config` owns environment and secret-file configuration.
- `internal/ingest` owns source adapters, topic classification, and scheduled ingestion.
- `internal/model` contains the article domain type.
- `internal/store` owns PostgreSQL persistence and embedded, ordered SQL migrations.

The browser talks to a same-origin `/api` route. Vite proxies it to Go in development; the production image serves the compiled React application and API from the Go server. PostgreSQL is reachable only from the production Compose network.

## Data flow

1. The hourly ingestion service fetches each configured source with a timeout.
2. The classifier keeps only AI, Finance, and Tech articles.
3. The PostgreSQL store upserts articles and maintains full-text/trigram search indexes.
4. The React feature calls the typed API module. Its decoder checks the untrusted JSON response before UI code uses it.

## Operational baseline

Production Compose uses a secret file for the database password, a non-root application container, read-only root filesystem, restricted capabilities, health checks, bounded container logs, and a private database port. See [SECURITY.md](../SECURITY.md) for deployment responsibilities and the explicit non-compliance disclaimer.
