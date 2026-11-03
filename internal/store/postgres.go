package store

import (
	"context"
	"database/sql"
	"embed"
	"fmt"
	"strings"
	"time"

	"github.com/lib/pq"
	_ "github.com/lib/pq"

	"xo-news/internal/model"
)

//go:embed migrations/*.sql
var migrations embed.FS

type Store struct {
	db *sql.DB
}

var ErrNotFound = sql.ErrNoRows

func Open(ctx context.Context, databaseURL string) (*Store, error) {
	db, err := sql.Open("postgres", databaseURL)
	if err != nil {
		return nil, fmt.Errorf("open PostgreSQL connection: %w", err)
	}
	db.SetMaxOpenConns(12)
	db.SetMaxIdleConns(4)
	db.SetConnMaxLifetime(30 * time.Minute)
	if err := db.PingContext(ctx); err != nil {
		db.Close()
		return nil, fmt.Errorf("connect to PostgreSQL: %w", err)
	}
	migrationFiles, err := migrations.ReadDir("migrations")
	if err != nil {
		db.Close()
		return nil, fmt.Errorf("list database migrations: %w", err)
	}
	for _, file := range migrationFiles {
		migration, err := migrations.ReadFile("migrations/" + file.Name())
		if err != nil {
			db.Close()
			return nil, fmt.Errorf("read database migration %q: %w", file.Name(), err)
		}
		if _, err := db.ExecContext(ctx, string(migration)); err != nil {
			db.Close()
			return nil, fmt.Errorf("apply database migration %q: %w", file.Name(), err)
		}
	}
	return &Store{db: db}, nil
}

func (s *Store) Close() error {
	return s.db.Close()
}

func (s *Store) UpsertArticles(ctx context.Context, articles []model.Article) error {
	if len(articles) == 0 {
		return nil
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin article upsert: %w", err)
	}
	defer tx.Rollback()

	const statement = `
	INSERT INTO articles (id, source, title, publisher, categories, summary, content, published_at, source_url, image_url, image_alt)
	VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
ON CONFLICT (id) DO UPDATE SET
    source = EXCLUDED.source,
    title = EXCLUDED.title,
    publisher = EXCLUDED.publisher,
    categories = EXCLUDED.categories,
    summary = EXCLUDED.summary,
    content = EXCLUDED.content,
    published_at = EXCLUDED.published_at,
    source_url = EXCLUDED.source_url,
    image_url = EXCLUDED.image_url,
    image_alt = EXCLUDED.image_alt,
    updated_at = now()`
	for _, article := range articles {
		if _, err := tx.ExecContext(ctx, statement,
			article.ID, article.Source, article.Title, article.Publisher,
			pq.Array(article.Categories), article.Summary, article.Content, article.PublishedAt,
			article.SourceURL, article.ImageURL, article.ImageAlt,
		); err != nil {
			return fmt.Errorf("upsert article %q: %w", article.ID, err)
		}
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit article upserts: %w", err)
	}
	return nil
}

func (s *Store) ListArticles(ctx context.Context, query string, categories []string, order string, limit, offset int, dateStart, dateEnd *time.Time) ([]model.Article, error) {
	conditions := make([]string, 0, 3)
	args := make([]any, 0, 6)
	if query = strings.TrimSpace(query); query != "" {
		args = append(args, query)
		searchPlaceholder := fmt.Sprintf("$%d", len(args))
		args = append(args, "%"+escapeLikePattern(query)+"%")
		containsPlaceholder := fmt.Sprintf("$%d", len(args))
		conditions = append(conditions, fmt.Sprintf(
			"(search_vector @@ websearch_to_tsquery('english', %s) OR title %%> %s OR publisher %%> %s OR summary %%> %s OR content %%> %s OR title ILIKE %s ESCAPE '\\' OR publisher ILIKE %s ESCAPE '\\' OR summary ILIKE %s ESCAPE '\\' OR content ILIKE %s ESCAPE '\\')",
			searchPlaceholder, searchPlaceholder, searchPlaceholder, searchPlaceholder, searchPlaceholder,
			containsPlaceholder, containsPlaceholder, containsPlaceholder, containsPlaceholder,
		))
	}
	if len(categories) != 0 {
		args = append(args, pq.Array(categories))
		conditions = append(conditions, fmt.Sprintf("categories && $%d::text[]", len(args)))
	}
	if dateStart != nil && dateEnd != nil {
		args = append(args, *dateStart)
		startPlaceholder := fmt.Sprintf("$%d", len(args))
		args = append(args, *dateEnd)
		endPlaceholder := fmt.Sprintf("$%d", len(args))
		conditions = append(conditions, fmt.Sprintf("published_at >= %s AND published_at < %s", startPlaceholder, endPlaceholder))
	}

	statement := `SELECT id, source, title, publisher, categories, summary, ''::text AS content, published_at, source_url, image_url, image_alt FROM articles`
	if len(conditions) != 0 {
		statement += " WHERE " + strings.Join(conditions, " AND ")
	}
	if query != "" {
		queryPlaceholder := "$1"
		direction := "DESC"
		if order == "oldest" {
			direction = "ASC"
		}
		statement += fmt.Sprintf(` ORDER BY (
			ts_rank_cd(search_vector, websearch_to_tsquery('english', %s), 32)
			+ GREATEST(
				word_similarity(%s, title) * 0.35,
				word_similarity(%s, publisher) * 0.20,
				word_similarity(%s, summary) * 0.10,
				word_similarity(%s, content) * 0.08
			)
			+ CASE
				WHEN title ILIKE $2 ESCAPE E'\\' THEN 1.0
				WHEN publisher ILIKE $2 ESCAPE E'\\' THEN 0.7
				WHEN summary ILIKE $2 ESCAPE E'\\' OR content ILIKE $2 ESCAPE E'\\' THEN 0.4
				ELSE 0
			END
		) DESC, published_at %s, id ASC`, queryPlaceholder, queryPlaceholder, queryPlaceholder, queryPlaceholder, queryPlaceholder, direction)
	} else if order == "oldest" {
		statement += " ORDER BY published_at ASC, id ASC"
	} else {
		statement += " ORDER BY published_at DESC, id ASC"
	}
	args = append(args, limit)
	statement += fmt.Sprintf(" LIMIT $%d", len(args))
	args = append(args, offset)
	statement += fmt.Sprintf(" OFFSET $%d", len(args))
	rows, err := s.db.QueryContext(ctx, statement, args...)
	if err != nil {
		return nil, fmt.Errorf("query articles: %w", err)
	}
	defer rows.Close()

	articles := make([]model.Article, 0)
	for rows.Next() {
		var article model.Article
		var categories pq.StringArray
		if err := rows.Scan(
			&article.ID, &article.Source, &article.Title, &article.Publisher,
			&categories, &article.Summary, &article.Content, &article.PublishedAt, &article.SourceURL,
			&article.ImageURL, &article.ImageAlt,
		); err != nil {
			return nil, fmt.Errorf("scan article: %w", err)
		}
		article.Categories = []string(categories)
		articles = append(articles, article)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate articles: %w", err)
	}
	return articles, nil
}

func (s *Store) GetArticle(ctx context.Context, id string) (model.Article, error) {
	var article model.Article
	var categories pq.StringArray
	err := s.db.QueryRowContext(ctx, `
SELECT id, source, title, publisher, categories, summary, content, published_at, source_url, image_url, image_alt
FROM articles WHERE id = $1`, id).Scan(
		&article.ID, &article.Source, &article.Title, &article.Publisher,
		&categories, &article.Summary, &article.Content, &article.PublishedAt, &article.SourceURL,
		&article.ImageURL, &article.ImageAlt,
	)
	if err != nil {
		return model.Article{}, err
	}
	article.Categories = []string(categories)
	return article, nil
}

func escapeLikePattern(value string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(value)
}
