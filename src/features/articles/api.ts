import {
  ARTICLE_CATEGORIES,
  type Article,
  type ArticleCategory,
  type ArticleSource,
  type SortOrder,
} from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isArticleCategory(value: unknown): value is ArticleCategory {
  return typeof value === 'string' && categorySet.has(value);
}

const categorySet: ReadonlySet<string> = new Set(ARTICLE_CATEGORIES);

export class ApiResponseError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiResponseError';
  }
}

function isArticleSource(value: unknown): value is ArticleSource {
  return value === 'x' || value === 'yahoo';
}

function isSecureURL(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.username === '' && url.password === '';
  } catch {
    return false;
  }
}

export function parseArticle(value: unknown): Article {
  if (!isRecord(value)) throw new Error('The server returned an invalid article.');
  const categories = Array.isArray(value.categories)
    ? value.categories.filter(isArticleCategory)
    : [];
  const allCategoriesValid =
    Array.isArray(value.categories) && categories.length === value.categories.length;
  if (
    typeof value.id !== 'string' ||
    value.id.length === 0 ||
    !isArticleSource(value.source) ||
    typeof value.title !== 'string' ||
    typeof value.publisher !== 'string' ||
    !allCategoriesValid ||
    typeof value.summary !== 'string' ||
    (value.content !== undefined && typeof value.content !== 'string') ||
    typeof value.publishedAt !== 'string' ||
    Number.isNaN(Date.parse(value.publishedAt)) ||
    !isSecureURL(value.sourceUrl) ||
    (value.imageUrl !== undefined && value.imageUrl !== '' && !isSecureURL(value.imageUrl))
  ) {
    throw new Error('The server returned an invalid article.');
  }
  return {
    id: value.id,
    source: value.source,
    title: value.title,
    publisher: value.publisher,
    categories,
    summary: value.summary,
    ...(typeof value.content === 'string' ? { content: value.content } : {}),
    publishedAt: value.publishedAt,
    sourceUrl: value.sourceUrl,
    ...(typeof value.imageUrl === 'string' ? { imageUrl: value.imageUrl } : {}),
    ...(typeof value.imageAlt === 'string' ? { imageAlt: value.imageAlt } : {}),
  };
}

async function decodeResponse(response: Response): Promise<unknown> {
  if (!response.ok) {
    const message = (await response.text()).trim();
    throw new ApiResponseError(
      response.status === 404
        ? 'Article not found.'
        : message || 'Unable to load articles. Check the API and database, then try again.',
      response.status,
    );
  }
  return response.json();
}

export const articlesApi = {
  async list(
    filters: {
      query: string;
      categories: ArticleCategory[];
      sort: SortOrder;
      date: string;
      timezone: string;
    },
    signal: AbortSignal,
    limit = 15,
    offset = 0,
  ): Promise<Article[]> {
    const params = new URLSearchParams({
      q: filters.query,
      sort: filters.sort,
      limit: String(limit),
      offset: String(offset),
    });
    if (filters.date) {
      params.set('date', filters.date);
      params.set('timezone', filters.timezone);
    }
    filters.categories.forEach((category) => params.append('category', category));
    const payload = await decodeResponse(await fetch(`/api/articles?${params}`, { signal }));
    if (!Array.isArray(payload)) throw new Error('The server returned an invalid article list.');
    return payload.map(parseArticle);
  },

  async get(id: string, signal: AbortSignal): Promise<Article> {
    return parseArticle(
      await decodeResponse(await fetch(`/api/articles/${encodeURIComponent(id)}`, { signal })),
    );
  },
};
