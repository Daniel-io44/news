package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"xo-news/internal/api"
	"xo-news/internal/config"
	"xo-news/internal/ingest"
	"xo-news/internal/store"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo})))
	if err := run(); err != nil {
		slog.Error("server stopped unexpectedly", "error", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	db, err := store.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer func() {
		if err := db.Close(); err != nil {
			slog.Error("close database connection failed", "error", err)
		}
	}()

	sources := []ingest.Source{
		ingest.NewYahoo(cfg.YahooRSSURL),
	}
	if strings.TrimSpace(cfg.XBearerToken) != "" {
		sources = append(sources, ingest.NewX(cfg.XBearerToken, cfg.XSearchQuery))
	} else {
		slog.Info("X ingestion is disabled", "configuration", "set X_BEARER_TOKEN to enable X API access")
	}
	worker := ingest.NewService(db, sources)
	workerDone := make(chan struct{})
	go func() {
		defer close(workerDone)
		worker.Run(ctx, cfg.IngestInterval)
	}()

	server := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           api.New(db),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    1 << 20,
		ErrorLog:          slog.NewLogLogger(slog.Default().Handler(), slog.LevelError),
	}
	shutdownDone := make(chan error, 1)
	go func() {
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := server.Shutdown(shutdownCtx); err != nil {
			shutdownDone <- err
			return
		}
		shutdownDone <- nil
	}()

	slog.Info("XO NEWS API listening", "address", cfg.HTTPAddr)
	listenErr := server.ListenAndServe()
	stop()
	shutdownErr := <-shutdownDone
	<-workerDone
	if listenErr != nil && !errors.Is(listenErr, http.ErrServerClosed) {
		return listenErr
	}
	if shutdownErr != nil {
		return fmt.Errorf("shutdown HTTP server: %w", shutdownErr)
	}
	return nil
}
