import type { Article } from '../types';
import { formatDate } from '../../../shared/lib/date';
import { ArticleImage } from '../../../shared/ui/ArticleImage';

interface ArticleCardProps {
  article: Article;
  titleId: string;
  animationDelay: number;
}

export function ArticleCard({ article, titleId, animationDelay }: ArticleCardProps) {
  return (
    <article className="card" style={{ animationDelay: `${animationDelay}ms` }}>
      <a
        className="card-link"
        href={`/?id=${encodeURIComponent(article.id)}`}
        aria-labelledby={titleId}
      >
        <div className="card-image">
          <ArticleImage article={article} />
          <span className="image-label">{article.source === 'x' ? 'X POST' : 'YAHOO NEWS'}</span>
        </div>
        <div className="card-content">
          <div className="card-meta">
            <span className="publisher-mark">{article.publisher.slice(0, 1)}</span>
            <span>{article.publisher}</span>
            <span className="source-label">{article.source === 'x' ? 'X' : 'YAHOO'}</span>
          </div>
          <div className="tags">
            {article.categories.map((category) => (
              <span key={category} className={`tag ${category.toLowerCase()}`}>
                {category}
              </span>
            ))}
          </div>
          <h3 id={titleId}>{article.title}</h3>
          <p>{article.summary}</p>
          <div className="card-bottom">
            <time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time>
          </div>
        </div>
      </a>
    </article>
  );
}
