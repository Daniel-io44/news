package ingest

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/xml"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"xo-news/internal/model"
)

type Yahoo struct {
	feedURL string
	client  *http.Client
}

func NewYahoo(feedURL string) *Yahoo {
	return &Yahoo{
		feedURL: feedURL,
		client:  &http.Client{Timeout: 20 * time.Second},
	}
}

func (y *Yahoo) Name() string { return "Yahoo Finance RSS" }

type rssDocument struct {
	Items []rssItem `xml:"channel>item"`
}

type rssItem struct {
	Title       string `xml:"title"`
	Description string `xml:"description"`
	Content     string `xml:"http://purl.org/rss/1.0/modules/content/ encoded"`
	Link        string `xml:"link"`
	PubDate     string `xml:"pubDate"`
	Enclosure   struct {
		URL string `xml:"url,attr"`
	} `xml:"enclosure"`
}

var htmlTags = regexp.MustCompile(`<[^>]*>`)
var blockTags = regexp.MustCompile(`(?i)<(?:br\s*/?|/p|/div|/li|/h[1-6]|/blockquote)\s*>`)

func (y *Yahoo) Fetch(ctx context.Context) ([]model.Article, error) {
	feed, err := url.Parse(y.feedURL)
	if err != nil || feed.Scheme != "https" || !isYahooHost(feed.Hostname()) {
		return nil, fmt.Errorf("YAHOO_RSS_URL must be an HTTPS Yahoo URL")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, y.feedURL, nil)
	if err != nil {
		return nil, fmt.Errorf("create Yahoo feed request: %w", err)
	}
	req.Header.Set("Accept", "application/rss+xml, application/xml, text/xml")
	req.Header.Set("User-Agent", "XO-News/1.0 (+news feed reader)")
	response, err := y.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("request Yahoo RSS feed: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("Yahoo RSS returned HTTP %d", response.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(response.Body, 5<<20))
	if err != nil {
		return nil, fmt.Errorf("read Yahoo RSS response: %w", err)
	}
	var document rssDocument
	if err := xml.Unmarshal(body, &document); err != nil {
		return nil, fmt.Errorf("parse Yahoo RSS response: %w", err)
	}

	articles := make([]model.Article, 0, len(document.Items))
	for _, item := range document.Items {
		title := strings.TrimSpace(item.Title)
		summary := plainText(item.Description)
		content := plainText(item.Content)
		categories := classify(title + " " + summary + " " + content)
		publishedAt, err := parsePublishedAt(item.PubDate)
		link := strings.TrimSpace(item.Link)
		if title == "" || len(categories) == 0 || err != nil || validHTTPSArticleURL(link) != nil {
			continue
		}
		digest := sha256.Sum256([]byte(link))
		imageURL := ""
		if validImageURL(item.Enclosure.URL) == nil {
			imageURL = strings.TrimSpace(item.Enclosure.URL)
		}
		articles = append(articles, model.Article{
			ID: "yahoo-" + hex.EncodeToString(digest[:16]), Source: "yahoo",
			Title: title, Publisher: "Yahoo Finance", Categories: categories,
			Summary: summary, Content: content, PublishedAt: publishedAt, SourceURL: link,
			ImageURL: imageURL, ImageAlt: title,
		})
	}
	return articles, nil
}

func validHTTPSArticleURL(raw string) error {
	parsed, err := url.ParseRequestURI(raw)
	if err != nil || parsed.Scheme != "https" || parsed.Hostname() == "" || parsed.User != nil {
		return fmt.Errorf("article URL must be an HTTPS URL without user info")
	}
	return nil
}

func isYahooHost(host string) bool {
	host = strings.ToLower(host)
	return host == "yahoo.com" || strings.HasSuffix(host, ".yahoo.com")
}

func validImageURL(raw string) error {
	parsed, err := url.ParseRequestURI(raw)
	if err != nil || parsed.Scheme != "https" {
		return fmt.Errorf("image URL must use HTTPS")
	}
	return nil
}

func parsePublishedAt(value string) (time.Time, error) {
	for _, layout := range []string{time.RFC1123Z, time.RFC1123, time.RFC822Z, time.RFC822, time.RFC3339} {
		if parsed, err := time.Parse(layout, strings.TrimSpace(value)); err == nil {
			return parsed.UTC(), nil
		}
	}
	return time.Time{}, fmt.Errorf("unsupported publication date %q", value)
}

func plainText(value string) string {
	text := strings.TrimSpace(value)
	if text == "" {
		return ""
	}
	text = blockTags.ReplaceAllString(text, "\n\n")
	text = htmlTags.ReplaceAllString(text, " ")
	text = html.UnescapeString(text)
	paragraphs := strings.Split(text, "\n")
	normalized := make([]string, 0, len(paragraphs))
	for _, paragraph := range paragraphs {
		paragraph = strings.Join(strings.Fields(paragraph), " ")
		if paragraph != "" {
			normalized = append(normalized, paragraph)
		} else if len(normalized) != 0 && normalized[len(normalized)-1] != "" {
			normalized = append(normalized, "")
		}
	}
	if len(normalized) != 0 && normalized[len(normalized)-1] == "" {
		normalized = normalized[:len(normalized)-1]
	}
	return strings.TrimSpace(strings.Join(normalized, "\n"))
}
