import type { Article } from '../types';
import { ArticleCard } from './ArticleCard';

interface ArticleGridProps {
  articles: Article[];
  busy: boolean;
}

export function ArticleGrid({ articles, busy }: ArticleGridProps) {
  return (
    <div
      id="articles"
      className={`grid ${busy ? 'is-busy' : ''}`}
      aria-busy={busy}
      key={articles.map((article) => article.id).join('|')}
    >
      {articles.map((article, index) => (
        <ArticleCard
          key={article.id}
          article={article}
          titleId={`title-${index}`}
          animationDelay={Math.min(index, 8) * 55}
        />
      ))}
      {busy &&
        Array.from({ length: Math.max(0, 6 - articles.length) }, (_, index) => (
          <article className="card-skeleton" aria-hidden="true" key={`skeleton-${index}`}>
            <div className="skeleton-image" />
            <div className="skeleton-content">
              <span className="skeleton-line skeleton-meta" />
              <span className="skeleton-line skeleton-tag" />
              <span className="skeleton-line skeleton-title" />
              <span className="skeleton-line skeleton-copy" />
              <span className="skeleton-line skeleton-copy skeleton-copy-short" />
              <span className="skeleton-line skeleton-date" />
            </div>
          </article>
        ))}
    </div>
  );
}
