export const ARTICLE_CATEGORIES = ['AI', 'Finance', 'Tech'] as const;

export type ArticleCategory = (typeof ARTICLE_CATEGORIES)[number];
export type ArticleSource = 'x' | 'yahoo';
export type SortOrder = 'newest' | 'oldest';

export interface Article {
  id: string;
  source: ArticleSource;
  title: string;
  publisher: string;
  categories: ArticleCategory[];
  summary: string;
  content?: string;
  publishedAt: string;
  sourceUrl: string;
  imageUrl?: string;
  imageAlt?: string;
}

export type RequestState = 'loading' | 'success' | 'error';
