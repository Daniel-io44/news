package ingest

import (
	"encoding/xml"
	"reflect"
	"strings"
	"testing"
	"time"
)

func TestClassifyFindsOnlyConfiguredTopics(t *testing.T) {
	got := classify("AI software changes financial technology and banking")
	want := []string{"AI", "Finance", "Tech"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("classify() = %v, want %v", got, want)
	}
	if got := classify("The article said a company made progress"); len(got) != 0 {
		t.Fatalf("classify() matched unrelated words: %v", got)
	}
}

func TestPlainTextRemovesMarkupAndDecodesEntities(t *testing.T) {
	got := plainText("<p>AI &amp; finance</p>")
	if got != "AI & finance" {
		t.Fatalf("plainText() = %q, want %q", got, "AI & finance")
	}
}

func TestYahooRSSReadsFullContentEncodedBody(t *testing.T) {
	const feed = `<rss xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><item><content:encoded><![CDATA[<p>First paragraph.</p><p>Second paragraph &amp; details.</p>]]></content:encoded></item></channel></rss>`
	var document rssDocument
	if err := xml.Unmarshal([]byte(feed), &document); err != nil {
		t.Fatal(err)
	}
	if len(document.Items) != 1 {
		t.Fatalf("parsed %d feed items, want 1", len(document.Items))
	}
	got := plainText(document.Items[0].Content)
	if want := "First paragraph.\n\nSecond paragraph & details."; got != want {
		t.Fatalf("full RSS content = %q, want %q", got, want)
	}
}

func TestPlainTextPreservesParagraphBreaks(t *testing.T) {
	got := plainText(strings.TrimSpace("<div>AI news</div><div>Finance news</div>"))
	if want := "AI news\n\nFinance news"; got != want {
		t.Fatalf("plainText() = %q, want %q", got, want)
	}
}

func TestValidHTTPSArticleURLAcceptsYahooSyndicationLinks(t *testing.T) {
	for _, raw := range []string{
		"https://finance.yahoo.com/news/story",
		"https://news.yahoo.com/story",
		"https://www.fool.com/investing/story",
	} {
		if err := validHTTPSArticleURL(raw); err != nil {
			t.Errorf("validHTTPSArticleURL(%q): %v", raw, err)
		}
	}
	for _, raw := range []string{
		"http://finance.yahoo.com/news",
		"javascript:alert(1)",
		"https://user@finance.yahoo.com/news",
		"/news/story",
	} {
		if err := validHTTPSArticleURL(raw); err == nil {
			t.Errorf("validHTTPSArticleURL(%q) unexpectedly succeeded", raw)
		}
	}
}

func TestParsePublishedAtNormalizesUTC(t *testing.T) {
	got, err := parsePublishedAt("Thu, 29 Oct 2026 16:00:00 -0400")
	if err != nil {
		t.Fatal(err)
	}
	want := time.Date(2026, 10, 29, 20, 0, 0, 0, time.UTC)
	if !got.Equal(want) {
		t.Fatalf("parsePublishedAt() = %s, want %s", got, want)
	}
}

func TestArticleTitleTruncatesOnRuneBoundary(t *testing.T) {
	got := articleTitle("AI 🧠 technology news", 8)
	if got != "AI 🧠 te…" {
		t.Fatalf("articleTitle() = %q", got)
	}
}
