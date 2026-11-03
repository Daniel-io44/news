package api

import (
	"bytes"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestArticleEndpointValidatesQueryParameters(t *testing.T) {
	handler := New(nil)
	tests := []struct {
		name string
		url  string
	}{
		{"category", "/api/articles?category=Science"},
		{"sort", "/api/articles?sort=random"},
		{"limit", "/api/articles?limit=501"},
		{"negative offset", "/api/articles?offset=-1"},
		{"excessive offset", "/api/articles?offset=1000001"},
		{"invalid offset", "/api/articles?offset=first"},
		{"date format", "/api/articles?date=10-31-2026"},
		{"invalid date", "/api/articles?date=2026-02-30"},
		{"invalid timezone", "/api/articles?date=2026-10-31&timezone=Nope/Zone"},
		{"timezone without date", "/api/articles?timezone=America/New_York"},
		{"query length", "/api/articles?q=" + strings.Repeat("a", 201)},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, test.url, nil)
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, request)
			if response.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want %d", response.Code, http.StatusBadRequest)
			}
		})
	}
}

func TestHealthEndpoint(t *testing.T) {
	handler := New(nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/health", nil))
	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusOK)
	}
	if response.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Fatal("security response header missing")
	}
	if response.Header().Get("X-Frame-Options") != "DENY" {
		t.Fatal("frame protection header missing")
	}
	if response.Header().Get("X-Request-ID") == "" {
		t.Fatal("request ID header missing")
	}
	if response.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("API cache-control header missing")
	}
	if response.Header().Get("Content-Security-Policy") == "" {
		t.Fatal("content security policy header missing")
	}
}

func TestRequestLogsExcludeQueryParameters(t *testing.T) {
	previousLogger := slog.Default()
	var logs bytes.Buffer
	slog.SetDefault(slog.New(slog.NewJSONHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previousLogger) })

	handler := New(nil)
	request := httptest.NewRequest(http.MethodGet, "/api/health?access_token=sensitive-value", nil)
	handler.ServeHTTP(httptest.NewRecorder(), request)
	if strings.Contains(logs.String(), "sensitive-value") || strings.Contains(logs.String(), "access_token") {
		t.Fatalf("request log included query parameters: %s", logs.String())
	}
}
