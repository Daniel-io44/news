package model

import "time"

type Article struct {
	ID          string    `json:"id"`
	Title       string    `json:"title"`
	Publisher   string    `json:"publisher"`
	Categories  []string  `json:"categories"`
	Summary     string    `json:"summary"`
	Content     string    `json:"content,omitempty"`
	PublishedAt time.Time `json:"publishedAt"`
	SourceURL   string    `json:"sourceUrl"`
	ImageURL    string    `json:"imageUrl,omitempty"`
	ImageAlt    string    `json:"imageAlt,omitempty"`
	Source      string    `json:"source"`
}
