package ingest

import (
	"context"
	"log/slog"
	"time"

	"xo-news/internal/model"
)

type Repository interface {
	UpsertArticles(context.Context, []model.Article) error
}

type Source interface {
	Name() string
	Fetch(context.Context) ([]model.Article, error)
}

type Service struct {
	repository Repository
	sources    []Source
}

func NewService(repository Repository, sources []Source) *Service {
	return &Service{repository: repository, sources: sources}
}

func (s *Service) Run(ctx context.Context, interval time.Duration) {
	s.sync(ctx)
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			s.sync(ctx)
		}
	}
}

func (s *Service) sync(parent context.Context) {
	for _, source := range s.sources {
		ctx, cancel := context.WithTimeout(parent, 90*time.Second)
		articles, err := source.Fetch(ctx)
		if err == nil {
			err = s.repository.UpsertArticles(ctx, articles)
		}
		cancel()
		if err != nil {
			slog.Error("news ingestion failed", "source", source.Name(), "error", err)
			continue
		}
		slog.Info("news ingestion completed", "source", source.Name(), "articles_saved", len(articles))
	}
}
