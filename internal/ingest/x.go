package ingest

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"xo-news/internal/model"
)

const xRecentSearchURL = "https://api.x.com/2/tweets/search/recent"

type X struct {
	token  string
	query  string
	client *http.Client
}

func NewX(token, query string) *X {
	return &X{
		token:  token,
		query:  query,
		client: &http.Client{Timeout: 20 * time.Second},
	}
}

func (x *X) Name() string { return "X API" }

type xSearchResponse struct {
	Data []struct {
		ID          string `json:"id"`
		Text        string `json:"text"`
		AuthorID    string `json:"author_id"`
		CreatedAt   string `json:"created_at"`
		Attachments struct {
			MediaKeys []string `json:"media_keys"`
		} `json:"attachments"`
	} `json:"data"`
	Includes struct {
		Users []struct {
			ID       string `json:"id"`
			Name     string `json:"name"`
			Username string `json:"username"`
		} `json:"users"`
		Media []struct {
			MediaKey        string `json:"media_key"`
			URL             string `json:"url"`
			PreviewImageURL string `json:"preview_image_url"`
			AltText         string `json:"alt_text"`
		} `json:"media"`
	} `json:"includes"`
}

func (x *X) Fetch(ctx context.Context) ([]model.Article, error) {
	if strings.TrimSpace(x.token) == "" {
		return nil, fmt.Errorf("X_BEARER_TOKEN is required")
	}
	params := url.Values{
		"query":        {x.query},
		"max_results":  {"100"},
		"tweet.fields": {"created_at,author_id,attachments"},
		"expansions":   {"author_id,attachments.media_keys"},
		"user.fields":  {"name,username"},
		"media.fields": {"url,preview_image_url,alt_text"},
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, xRecentSearchURL+"?"+params.Encode(), nil)
	if err != nil {
		return nil, fmt.Errorf("create X search request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+x.token)
	req.Header.Set("Accept", "application/json")
	response, err := x.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("request X recent search: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("X recent search returned HTTP %d", response.StatusCode)
	}
	var result xSearchResponse
	if err := json.NewDecoder(io.LimitReader(response.Body, 5<<20)).Decode(&result); err != nil {
		return nil, fmt.Errorf("decode X recent search: %w", err)
	}

	users := make(map[string]struct {
		name     string
		username string
	}, len(result.Includes.Users))
	for _, user := range result.Includes.Users {
		users[user.ID] = struct {
			name     string
			username string
		}{name: user.Name, username: user.Username}
	}
	media := make(map[string]struct {
		url string
		alt string
	}, len(result.Includes.Media))
	for _, item := range result.Includes.Media {
		imageURL := item.URL
		if imageURL == "" {
			imageURL = item.PreviewImageURL
		}
		if validImageURL(imageURL) == nil {
			media[item.MediaKey] = struct {
				url string
				alt string
			}{url: imageURL, alt: item.AltText}
		}
	}

	articles := make([]model.Article, 0, len(result.Data))
	for _, post := range result.Data {
		categories := classify(post.Text)
		publishedAt, err := time.Parse(time.RFC3339, post.CreatedAt)
		if len(categories) == 0 || err != nil {
			continue
		}
		user := users[post.AuthorID]
		publisher := user.name
		if publisher == "" {
			publisher = "X"
		}
		username := user.username
		if username == "" {
			username = "i/web"
		}
		imageURL, imageAlt := "", ""
		for _, key := range post.Attachments.MediaKeys {
			if item, ok := media[key]; ok {
				imageURL, imageAlt = item.url, item.alt
				break
			}
		}
		title := articleTitle(post.Text, 110)
		if title == "" {
			continue
		}
		articles = append(articles, model.Article{
			ID: "x-" + post.ID, Source: "x", Title: title, Publisher: publisher,
			Categories: categories, Summary: post.Text, Content: post.Text, PublishedAt: publishedAt.UTC(),
			SourceURL: "https://x.com/i/status/" + url.PathEscape(post.ID),
			ImageURL:  imageURL, ImageAlt: imageAlt,
		})
	}
	return articles, nil
}
