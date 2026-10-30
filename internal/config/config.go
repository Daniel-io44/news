package config

import (
	"fmt"
	"net"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	DatabaseURL    string
	HTTPAddr       string
	YahooRSSURL    string
	XBearerToken   string
	XSearchQuery   string
	IngestInterval time.Duration
}

func Load() (Config, error) {
	cfg := Config{
		HTTPAddr:     valueOr("HTTP_ADDR", "127.0.0.1:8080"),
		YahooRSSURL:  valueOr("YAHOO_RSS_URL", "https://feeds.finance.yahoo.com/rss/2.0/headline?s=%5EGSPC%2CAAPL%2CMSFT%2CNVDA%2CGOOGL%2CAMZN%2CMETA&region=US&lang=en-US"),
		XSearchQuery: valueOr("X_SEARCH_QUERY", `(AI OR "artificial intelligence" OR "machine learning" OR finance OR financial OR technology OR tech) -is:retweet lang:en`),
	}
	xBearerToken, err := secretFromEnvironment("X_BEARER_TOKEN", "X_BEARER_TOKEN_FILE")
	if err != nil {
		return Config{}, err
	}
	cfg.XBearerToken = xBearerToken
	databaseURL, err := databaseURLFromEnvironment()
	if err != nil {
		return Config{}, err
	}
	cfg.DatabaseURL = databaseURL
	interval := valueOr("INGEST_INTERVAL", "1h")
	parsedInterval, err := time.ParseDuration(interval)
	if err != nil || parsedInterval <= 0 {
		return Config{}, fmt.Errorf("INGEST_INTERVAL must be a positive Go duration (received %q)", interval)
	}
	cfg.IngestInterval = parsedInterval
	return cfg, nil
}

func secretFromEnvironment(valueKey, fileKey string) (string, error) {
	if value := strings.TrimSpace(os.Getenv(valueKey)); value != "" {
		return value, nil
	}
	path := strings.TrimSpace(os.Getenv(fileKey))
	if path == "" {
		return "", nil
	}
	secret, err := os.ReadFile(path)
	if err != nil {
		return "", fmt.Errorf("read %s: %w", fileKey, err)
	}
	return strings.TrimSpace(string(secret)), nil
}

func databaseURLFromEnvironment() (string, error) {
	if databaseURL := strings.TrimSpace(os.Getenv("DATABASE_URL")); databaseURL != "" {
		return databaseURL, nil
	}

	passwordPath := strings.TrimSpace(os.Getenv("DATABASE_PASSWORD_FILE"))
	if passwordPath == "" {
		return "", fmt.Errorf("DATABASE_URL or DATABASE_PASSWORD_FILE is required")
	}
	passwordBytes, err := os.ReadFile(passwordPath)
	if err != nil {
		return "", fmt.Errorf("read database password file: %w", err)
	}
	password := strings.TrimRight(string(passwordBytes), "\r\n")
	if password == "" {
		return "", fmt.Errorf("database password file is empty")
	}

	port := valueOr("DATABASE_PORT", "5432")
	portNumber, err := strconv.Atoi(port)
	if err != nil || portNumber < 1 || portNumber > 65535 {
		return "", fmt.Errorf("DATABASE_PORT must be between 1 and 65535")
	}
	sslMode := valueOr("DATABASE_SSLMODE", "require")
	switch sslMode {
	case "disable", "allow", "prefer", "require", "verify-ca", "verify-full":
	default:
		return "", fmt.Errorf("DATABASE_SSLMODE has an unsupported value")
	}
	connection := &url.URL{
		Scheme: "postgres",
		User:   url.UserPassword(valueOr("DATABASE_USER", "xo_news"), password),
		Host:   net.JoinHostPort(valueOr("DATABASE_HOST", "postgres"), port),
		Path:   "/" + valueOr("DATABASE_NAME", "xo_news"),
	}
	query := connection.Query()
	query.Set("sslmode", sslMode)
	connection.RawQuery = query.Encode()
	return connection.String(), nil
}

func valueOr(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}
