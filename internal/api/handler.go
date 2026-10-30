package api

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"xo-news/internal/store"
)

type Handler struct {
	store *store.Store
}

func New(database *store.Store) http.Handler {
	handler := &Handler{store: database}
	mux := http.NewServeMux()
	mux.HandleFunc("/api/health", handler.health)
	mux.HandleFunc("/api/articles", handler.articles)
	mux.HandleFunc("/api/articles/", handler.article)

	if _, err := os.Stat("web/dist"); err == nil {
		static := http.FileServer(http.Dir("web/dist"))
		mux.Handle("/", spaFallback(static))
	}
	return securityHeaders(requestLogger(mux))
}

func (h *Handler) health(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (h *Handler) articles(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	if len(query) > 200 {
		http.Error(w, "q must be 200 characters or fewer", http.StatusBadRequest)
		return
	}
	categories := r.URL.Query()["category"]
	for _, category := range categories {
		if category != "AI" && category != "Finance" && category != "Tech" {
			http.Error(w, "category must be AI, Finance, or Tech", http.StatusBadRequest)
			return
		}
	}
	order := r.URL.Query().Get("sort")
	if order == "" {
		order = "newest"
	}
	if order != "newest" && order != "oldest" {
		http.Error(w, "sort must be newest or oldest", http.StatusBadRequest)
		return
	}
	limit := 200
	if raw := r.URL.Query().Get("limit"); raw != "" {
		value, err := strconv.Atoi(raw)
		if err != nil || value < 1 || value > 500 {
			http.Error(w, "limit must be between 1 and 500", http.StatusBadRequest)
			return
		}
		limit = value
	}
	articles, err := h.store.ListArticles(r.Context(), query, categories, order, limit)
	if err != nil {
		slog.Error("list articles failed", "error", err)
		http.Error(w, "unable to load articles", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, articles)
}

func (h *Handler) article(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimPrefix(r.URL.Path, "/api/articles/")
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if id == "" || strings.Contains(id, "/") {
		http.NotFound(w, r)
		return
	}
	article, err := h.store.GetArticle(r.Context(), id)
	if errors.Is(err, store.ErrNotFound) {
		http.NotFound(w, r)
		return
	}
	if err != nil {
		slog.Error("get article failed", "error", err)
		http.Error(w, "unable to load article", http.StatusInternalServerError)
		return
	}
	writeJSON(w, http.StatusOK, article)
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(value); err != nil {
		slog.Error("encode API response failed", "error", err)
	}
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (w *statusRecorder) WriteHeader(status int) {
	if w.status != 0 {
		return
	}
	w.status = status
	w.ResponseWriter.WriteHeader(status)
}

func (w *statusRecorder) Write(body []byte) (int, error) {
	if w.status == 0 {
		w.WriteHeader(http.StatusOK)
	}
	return w.ResponseWriter.Write(body)
}

func (w *statusRecorder) Unwrap() http.ResponseWriter {
	return w.ResponseWriter
}

func requestLogger(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var requestID [16]byte
		if _, err := rand.Read(requestID[:]); err != nil {
			slog.Error("generate request ID failed", "error", err)
			http.Error(w, "internal server error", http.StatusInternalServerError)
			return
		}
		id := hex.EncodeToString(requestID[:])
		w.Header().Set("X-Request-ID", id)
		recorder := &statusRecorder{ResponseWriter: w}
		started := time.Now()
		next.ServeHTTP(recorder, r)
		status := recorder.status
		if status == 0 {
			status = http.StatusOK
		}
		route := "unmatched"
		switch {
		case r.URL.Path == "/api/health":
			route = "/api/health"
		case r.URL.Path == "/api/articles":
			route = "/api/articles"
		case strings.HasPrefix(r.URL.Path, "/api/articles/"):
			route = "/api/articles/{id}"
		}
		slog.Info("http request completed",
			"request_id", id,
			"method", r.Method,
			"route", route,
			"status", status,
			"duration_ms", time.Since(started).Milliseconds(),
		)
	})
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Permissions-Policy", "camera=(), geolocation=(), microphone=()")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; img-src 'self' https: data:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'")
		if strings.HasPrefix(r.URL.Path, "/api/") {
			w.Header().Set("Cache-Control", "no-store")
		}
		next.ServeHTTP(w, r)
	})
}

func spaFallback(static http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") {
			http.NotFound(w, r)
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		static.ServeHTTP(w, r)
	})
}
