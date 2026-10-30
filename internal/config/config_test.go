package config

import (
	"net/url"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestLoadDefaultsToHourlyIngestion(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://localhost/xo_news?sslmode=disable")
	t.Setenv("DATABASE_PASSWORD_FILE", "")
	t.Setenv("X_BEARER_TOKEN", "")
	t.Setenv("X_BEARER_TOKEN_FILE", "")
	t.Setenv("INGEST_INTERVAL", "")

	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.IngestInterval != time.Hour {
		t.Fatalf("IngestInterval = %s, want 1h", cfg.IngestInterval)
	}
	if cfg.YahooRSSURL == "" || cfg.XSearchQuery == "" {
		t.Fatal("expected source defaults to be configured")
	}
}

func TestLoadRejectsInvalidIngestionInterval(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://localhost/xo_news?sslmode=disable")
	t.Setenv("DATABASE_PASSWORD_FILE", "")
	t.Setenv("INGEST_INTERVAL", "0s")
	if _, err := Load(); err == nil {
		t.Fatal("Load() accepted a zero ingestion interval")
	}
}

func TestLoadRequiresDatabaseCredentials(t *testing.T) {
	t.Setenv("DATABASE_URL", "")
	t.Setenv("DATABASE_PASSWORD_FILE", "")
	if _, err := Load(); err == nil {
		t.Fatal("Load accepted missing database credentials")
	}
}

func TestLoadBuildsDatabaseURLFromSecretFile(t *testing.T) {
	passwordFile := filepath.Join(t.TempDir(), "database-password")
	if err := os.WriteFile(passwordFile, []byte("secret with spaces\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("DATABASE_URL", "")
	t.Setenv("DATABASE_PASSWORD_FILE", passwordFile)
	t.Setenv("DATABASE_HOST", "postgres")
	t.Setenv("DATABASE_PORT", "5432")
	t.Setenv("DATABASE_USER", "xo_news")
	t.Setenv("DATABASE_NAME", "xo_news")
	t.Setenv("DATABASE_SSLMODE", "disable")

	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	parsed, err := url.Parse(cfg.DatabaseURL)
	if err != nil {
		t.Fatal(err)
	}
	password, ok := parsed.User.Password()
	if !ok || password != "secret with spaces" {
		t.Fatalf("database URL password = %q", password)
	}
	if parsed.Host != "postgres:5432" || parsed.Path != "/xo_news" {
		t.Fatalf("database URL target = %q%s", parsed.Host, parsed.Path)
	}
}

func TestLoadReadsXBearerTokenFromSecretFile(t *testing.T) {
	passwordFile := filepath.Join(t.TempDir(), "database-password")
	tokenFile := filepath.Join(t.TempDir(), "x-token")
	if err := os.WriteFile(passwordFile, []byte("db-secret"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(tokenFile, []byte("x-secret-token\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("DATABASE_URL", "")
	t.Setenv("DATABASE_PASSWORD_FILE", passwordFile)
	t.Setenv("X_BEARER_TOKEN", "")
	t.Setenv("X_BEARER_TOKEN_FILE", tokenFile)

	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.XBearerToken != "x-secret-token" {
		t.Fatal("X bearer token secret file was not loaded")
	}
}
