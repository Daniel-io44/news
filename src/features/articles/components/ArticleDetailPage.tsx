import { useEffect } from 'react';
import { useArticle } from '../hooks/useArticle';
import { formatDate } from '../../../shared/lib/date';
import { ArticleImage } from '../../../shared/ui/ArticleImage';
import { Icon } from '../../../shared/ui/Icon';

interface ArticleDetailPageProps {
  id: string;
}

export function ArticleDetailPage({ id }: ArticleDetailPageProps) {
  const { article, state, error } = useArticle(id);

  useEffect(() => {
    if (article) document.title = `${article.title} — XO NEWS`;
    return () => {
      document.title = 'XO NEWS — A clearer view';
    };
  }, [article]);

  return (
    <main className="source">
      <a className="pill-button back-link" href="/#articles-section">
        <span className="button-icon">
          <Icon name="arrow-left" />
        </span>
        <span>Back to articles</span>
      </a>
      {state === 'error' ? (
        <p className="empty" role="alert">
          {error}
        </p>
      ) : state === 'loading' ? (
        <p role="status">Loading article…</p>
      ) : article ? (
        <article id="article">
          <p className="article-meta">
            {article.publisher} · {formatDate(article.publishedAt)} ·{' '}
            {article.categories.join(' / ')}
          </p>
          <h1>{article.title}</h1>
          {article.imageUrl && (
            <figure className="article-figure">
              <ArticleImage article={article} />
            </figure>
          )}
          <div className="article-content">
            {(article.content || article.summary).split(/\n{2,}/).map((paragraph, index) => (
              <p key={`${index}-${paragraph.slice(0, 24)}`}>{paragraph}</p>
            ))}
          </div>
          {!article.content && (
            <p className="article-source-note">
              Showing the available feed excerpt. Open the original page for the full article.
            </p>
          )}
          <a className="pill-button" href={article.sourceUrl} target="_blank" rel="noreferrer">
            Open original article
            <span className="button-icon">
              <Icon name="external" />
            </span>
          </a>
        </article>
      ) : null}
    </main>
  );
}
