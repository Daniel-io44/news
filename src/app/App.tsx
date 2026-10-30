import { ArticleDetailPage } from '../features/articles/components/ArticleDetailPage';
import { NewsPage } from '../features/news/NewsPage';
import { useTheme } from '../shared/hooks/useTheme';
import { SiteHeader } from '../shared/ui/SiteHeader';

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const articleId = new URLSearchParams(window.location.search).get('id');

  return (
    <>
      {!articleId && (
        <a className="skip-link" href="#articles-section">
          Skip to articles
        </a>
      )}
      {articleId ? (
        <>
          <SiteHeader theme={theme} onToggleTheme={toggleTheme} />
          <ArticleDetailPage id={articleId} />
        </>
      ) : (
        <NewsPage theme={theme} onToggleTheme={toggleTheme} />
      )}
    </>
  );
}
