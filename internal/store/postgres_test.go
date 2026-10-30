package store

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/lib/pq"

	"xo-news/internal/model"
)

func TestListArticlesRanksAndFuzzyMatches(t *testing.T) {
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set TEST_DATABASE_URL to run PostgreSQL search integration test")
	}

	ctx := context.Background()
	database, err := Open(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	defer database.Close()

	suffix := time.Now().UTC().Format("20060102150405.000000000")
	articleIDs := []string{"search-title-" + suffix, "search-summary-" + suffix, "search-prefix-" + suffix}
	defer func() {
		if _, err := database.db.ExecContext(ctx, `DELETE FROM articles WHERE id = ANY($1)`, pq.Array(articleIDs)); err != nil {
			t.Errorf("clean up search fixtures: %v", err)
		}
	}()

	now := time.Now().UTC()
	err = database.UpsertArticles(ctx, []model.Article{
		{
			ID: articleIDs[0], Source: "yahoo", Title: "Artificial Intelligence chips expand",
			Publisher: "Tech Daily", Categories: []string{"Tech"}, Summary: "Chip industry update.",
			PublishedAt: now.Add(-time.Hour), SourceURL: "https://example.test/" + articleIDs[0],
		},
		{
			ID: articleIDs[1], Source: "yahoo", Title: "Markets rally after earnings",
			Publisher: "Finance Daily", Categories: []string{"Finance"},
			Summary:     "Artificial Intelligence companies report strong growth.",
			PublishedAt: now, SourceURL: "https://example.test/" + articleIDs[1],
		},
		{
			ID: articleIDs[2], Source: "yahoo", Title: "Tesla all models get a software update",
			Publisher: "Tech Daily", Categories: []string{"Tech"},
			Summary: "An update to electric vehicle software.", Content: "Tesla announced an update.",
			PublishedAt: now, SourceURL: "https://example.test/" + articleIDs[2],
		},
	})
	if err != nil {
		t.Fatal(err)
	}

	articles, err := database.ListArticles(ctx, "artifical intelligence", nil, "newest", 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(articles) == 0 || articles[0].ID != articleIDs[0] {
		t.Fatalf("fuzzy title match/ranking = %v, want %q first", articleIDsOf(articles), articleIDs[0])
	}

	articles, err = database.ListArticles(ctx, "tesl", nil, "newest", 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(articles) == 0 || articles[0].ID != articleIDs[2] {
		t.Fatalf("partial-word match = %v, want %q", articleIDsOf(articles), articleIDs[2])
	}

	articles, err = database.ListArticles(ctx, "announc", nil, "newest", 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(articles) == 0 || articles[0].ID != articleIDs[2] {
		t.Fatalf("partial content match = %v, want %q", articleIDsOf(articles), articleIDs[2])
	}

	detail, err := database.GetArticle(ctx, articleIDs[2])
	if err != nil {
		t.Fatal(err)
	}
	if detail.Content != "Tesla announced an update." {
		t.Fatalf("article content = %q, want full stored body", detail.Content)
	}
}

func TestEscapeLikePattern(t *testing.T) {
	got := escapeLikePattern(`50%_off\today`)
	if want := `50\%\_off\\today`; got != want {
		t.Fatalf("escapeLikePattern() = %q, want %q", got, want)
	}
}

func articleIDsOf(articles []model.Article) []string {
	ids := make([]string, len(articles))
	for i, article := range articles {
		ids[i] = article.ID
	}
	return ids
}
