package ingest

import (
	"regexp"
	"strings"
)

var topicPatterns = []struct {
	name    string
	pattern *regexp.Regexp
}{
	{"AI", regexp.MustCompile(`(?i)\b(ai|artificial intelligence|machine learning|deep learning|large language model|llm|generative ai|neural network|chatbot)\b`)},
	{"Finance", regexp.MustCompile(`(?i)\b(finance|financial|fintech|banking|bank|economy|economic|stock|stocks|market|markets|payment|payments|investment|investor|credit|lending|crypto|cryptocurrency)\b`)},
	{"Tech", regexp.MustCompile(`(?i)\b(technology|tech|software|hardware|cloud computing|cybersecurity|semiconductor|computing|data center|startup|app|digital)\b`)},
}

func classify(text string) []string {
	categories := make([]string, 0, len(topicPatterns))
	for _, topic := range topicPatterns {
		if topic.pattern.MatchString(text) {
			categories = append(categories, topic.name)
		}
	}
	return categories
}

func articleTitle(text string, limit int) string {
	fields := strings.Fields(text)
	title := strings.Join(fields, " ")
	runes := []rune(title)
	if len(runes) > limit {
		return string(runes[:limit-1]) + "…"
	}
	return title
}
