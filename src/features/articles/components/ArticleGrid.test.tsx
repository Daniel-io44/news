import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Article } from '../types';
import { ArticleGrid } from './ArticleGrid';

const article: Article = {
  id: 'yahoo-123',
  source: 'yahoo',
  title: 'Technology markets update',
  publisher: 'Yahoo Finance',
  categories: ['Tech'],
  summary: 'A market summary.',
  publishedAt: '2026-10-30T12:00:00Z',
  sourceUrl: 'https://finance.yahoo.com/news/example',
};

describe('ArticleGrid', () => {
  it('fills the remaining slots with skeletons while loading', () => {
    const { container } = render(<ArticleGrid articles={[article]} busy />);

    expect(container.querySelectorAll('.card, .card-skeleton')).toHaveLength(6);
    expect(container.querySelectorAll('.card-skeleton')).toHaveLength(5);
    expect(container.querySelector('.grid')?.getAttribute('aria-busy')).toBe('true');
  });

  it('keeps already rendered cards mounted when another page is appended', () => {
    const { container, rerender } = render(<ArticleGrid articles={[article]} busy={false} />);
    const firstCard = container.querySelector('.card');

    rerender(
      <ArticleGrid
        articles={[article, { ...article, id: 'yahoo-456', title: 'Another update' }]}
        busy={false}
      />,
    );

    expect(container.querySelector('.card')).toBe(firstCard);
    expect(container.querySelectorAll('.card')).toHaveLength(2);
  });
});
