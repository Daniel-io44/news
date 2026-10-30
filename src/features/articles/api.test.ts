import { describe, expect, it } from 'vitest';
import { parseArticle } from './api';

const validArticle = {
  id: 'yahoo-123',
  source: 'yahoo',
  title: 'Technology markets update',
  publisher: 'Yahoo Finance',
  categories: ['Tech'],
  summary: 'A market summary.',
  content: 'A complete article body.',
  publishedAt: '2026-10-30T12:00:00Z',
  sourceUrl: 'https://finance.yahoo.com/news/example',
  imageUrl: 'https://example.com/image.jpg',
  imageAlt: 'Markets',
};

describe('parseArticle', () => {
  it('decodes a valid article payload', () => {
    expect(parseArticle(validArticle)).toEqual(validArticle);
  });

  it('rejects unsafe article links and unknown categories', () => {
    expect(() => parseArticle({ ...validArticle, sourceUrl: 'javascript:alert(1)' })).toThrow(
      'invalid article',
    );
    expect(() => parseArticle({ ...validArticle, categories: ['Science'] })).toThrow(
      'invalid article',
    );
  });

  it('accepts article responses without full content for older records', () => {
    const legacyArticle: Record<string, unknown> = { ...validArticle };
    delete legacyArticle.content;
    expect(parseArticle(legacyArticle)).toEqual(legacyArticle);
  });

  it('preserves the full content provided by the API', () => {
    expect(parseArticle(validArticle).content).toBe('A complete article body.');
  });
});
