# XO NEWS

XO NEWS is a React frontend backed by a Go HTTP API and PostgreSQL. It ingests Yahoo Finance RSS and public X posts, keeps content classified as AI, Finance, or Tech, and refreshes the database hourly.

## Run locally

Requirements for local development: Go 1.21+, Node.js 20.19+ (or 22.12+), npm, and Docker Compose.

1. (Optional) Configure the service environment:

   ```sh
   cp .env.example .env
   # Add an X API bearer token to .env to enable X ingestion.
   ```

   The `.env` file is optional; the local database and Yahoo feed have defaults. X ingestion requires an X developer bearer token with access to the recent-search endpoint. Without it, Yahoo ingestion and the website still run; the server logs that X ingestion is disabled. Credentials stay on the backend and must not be added to React code. The Compose database password is for local development; change it and the matching `DATABASE_URL` before deployment.

2. Start the entire local stack with one command:

   ```sh
   npm install
   npm run dev
   ```

   This starts PostgreSQL with Docker Compose, waits for the Go API and its schema to be ready, and then launches Vite. Healthy XO API and Vite servers already running on their configured addresses are reused instead of starting conflicting duplicates. A Vite port occupied by another service produces a clear error. The launcher monitors a reused API and starts a managed Go API if the reused process stops and releases its port. The frontend retries temporary API/network failures with bounded backoff so it recovers when the API returns. An unrelated process on the API address produces a clear error; set `HTTP_ADDR` in `.env` to use another free port. Open http://127.0.0.1:5173. Press Ctrl+C to stop services started by this command; already-running services are left alone. Database data remains in its named Docker volume. The service ingests immediately, then repeats after `INGEST_INTERVAL` (one hour by default). X uses the official recent-search API; availability and rate limits depend on the X developer plan and account permissions.

Build and type-check the frontend with `npm run build`; run `npm run lint`, `npm run format:check`, and `npm test` before submitting changes. Run backend static analysis with `node go-tool.mjs vet ./cmd/... ./internal/...`.

## Production Docker deployment

The production Compose file builds a multi-stage image containing the React build and Go API. It publishes only the application port; PostgreSQL remains on the private Compose network. The application runs non-root with a read-only root filesystem and receives database and optional X credentials through Compose secret files.

Create a protected password file outside the repository and deploy:

```sh
install -d -m 700 "$HOME/.secrets/xo-news"
umask 077
openssl rand -hex 32 > "$HOME/.secrets/xo-news/postgres_password"
chmod 444 "$HOME/.secrets/xo-news/postgres_password"
export POSTGRES_PASSWORD_FILE="$HOME/.secrets/xo-news/postgres_password"
docker compose -f compose.production.yaml up --build -d
```

The secret directory is restricted to the deployment operator; the secret file is readable inside the container by its non-root application UID. To enable X ingestion, create a similarly protected token file, set its mode to `444`, and export `X_BEARER_TOKEN_FILE` with its absolute path before starting Compose. The default empty secret disables X ingestion. Do not copy production credentials into `.env` or commit them. The default published address is `127.0.0.1:8080`; place a maintained TLS reverse proxy in front of it and restrict access to that port. This Compose configuration is a hardened deployment baseline, not a complete SOC 2 control environment: see [SECURITY.md](./SECURITY.md).

## Data and filtering

- The API exposes `GET /api/articles`, `GET /api/articles/{id}`, and `GET /api/health`.
- List requests accept `q`, repeated `category` values (`AI`, `Finance`, `Tech`), `date` (`YYYY-MM-DD`), `timezone` (IANA timezone accompanying `date`), `sort` (`newest` or `oldest`), `limit` (1–500), and `offset` (0–1,000,000). The website initially filters to the visitor’s current local date and loads 15 articles at a time as the reader approaches the end of the list; choose another day or select **All dates** to browse the full archive.
- Search uses a weighted PostgreSQL full-text index, trigram similarity, and escaped substring matching across titles, publishers, summaries, and available article content. Partial terms (such as `tesl` matching `Tesla`) are supported. Results are ranked by relevance; `sort` orders equally relevant matches by date.
- Ingestion stores titles, summaries, available full RSS content, source links, dates, source labels, and available image metadata. Article detail shows the full body supplied by the feed/API, falling back to its summary when a source provides only an excerpt, and links to the original publisher page. The service does not scrape or republish full publisher pages.
- Topic classification is a small, editable keyword rule set in `internal/ingest/classify.go`. Articles without one of the supported topics are discarded.
- Article IDs are stable per source item and PostgreSQL upserts prevent duplicates on subsequent hourly runs.

## Configuration and source notes

Copy `.env.example` to `.env` and set values for your environment:

- `DATABASE_URL`: PostgreSQL connection string.
- `YAHOO_RSS_URL`: HTTPS Yahoo-hosted RSS feed URL (defaults to Yahoo Finance headlines for major market indexes and technology companies). Yahoo RSS entries may link to syndicated publishers; the site retains those original article links.
- `X_BEARER_TOKEN`: private X API bearer token; required to enable X ingestion.
- `X_SEARCH_QUERY`: X recent-search query, preconfigured with AI, finance, and technology terms.
- `INGEST_INTERVAL`: Go duration, default `1h`.
- `HTTP_ADDR`: API bind address, default `127.0.0.1:8080`.

The X API only returns content available to the configured developer plan. Use both sources in accordance with their terms, feed/API conditions, content rights, and rate limits. Yahoo feed changes or API access failures are reported in the backend logs; a failed source does not prevent the other source from being ingested.

## Project structure

See [docs/architecture.md](./docs/architecture.md) for the UI feature boundaries, Go service packages, request/data flow, and operational baseline.
