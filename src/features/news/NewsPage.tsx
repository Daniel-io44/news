import { useEffect, useRef, useState } from 'react';
import { ArticleGrid } from '../articles/components/ArticleGrid';
import { ArticleSearchControls } from '../articles/components/ArticleSearchControls';
import { useArticles } from '../articles/hooks/useArticles';
import { Hero } from './components/Hero';
import { SiteFooter } from './components/SiteFooter';
import type { Theme } from '../../shared/hooks/useTheme';
import { SiteHeader } from '../../shared/ui/SiteHeader';
import { Icon } from '../../shared/ui/Icon';

interface NewsPageProps {
  theme: Theme;
  onToggleTheme: () => void;
}

export function NewsPage({ theme, onToggleTheme }: NewsPageProps) {
  const homeSearchInput = useRef<HTMLInputElement>(null);
  const headerSearchInput = useRef<HTMLInputElement>(null);
  const dockSentinel = useRef<HTMLSpanElement>(null);
  const [searchDocked, setSearchDocked] = useState(false);
  const {
    query,
    setQuery,
    applyQuery,
    categories,
    toggleCategory,
    selectAllCategories,
    sort,
    setSort,
    articles,
    state,
    error,
    filtersActive,
    clearFilters,
  } = useArticles();

  useEffect(() => {
    let frame = 0;
    function updateDockState() {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const sentinel = dockSentinel.current;
        if (!sentinel) return;
        const headerHeight = Number.parseFloat(
          window.getComputedStyle(document.documentElement).getPropertyValue('--header-height'),
        );
        const nextDocked = sentinel.getBoundingClientRect().top < headerHeight;
        setSearchDocked((current) => (current === nextDocked ? current : nextDocked));
      });
    }

    window.addEventListener('scroll', updateDockState, { passive: true });
    window.addEventListener('resize', updateDockState);
    updateDockState();
    return () => {
      window.removeEventListener('scroll', updateDockState);
      window.removeEventListener('resize', updateDockState);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      const target = event.target;
      const isEditing =
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
      if (event.key === '/' && !isEditing) {
        event.preventDefault();
        (searchDocked ? headerSearchInput.current : homeSearchInput.current)?.focus();
      }
    }
    document.addEventListener('keydown', handleShortcut);
    return () => {
      document.removeEventListener('keydown', handleShortcut);
    };
  }, [searchDocked]);

  function searchControls(searchInput: typeof homeSearchInput, location: 'home' | 'header') {
    return (
      <ArticleSearchControls
        query={query}
        searchInput={searchInput}
        onQueryChange={setQuery}
        onSubmitQuery={applyQuery}
        selectedCategories={categories}
        onToggleCategory={toggleCategory}
        onSelectAll={selectAllCategories}
        onSearchBlur={() => {
          const sentinelTop = dockSentinel.current?.getBoundingClientRect().top ?? Infinity;
          const headerHeight = Number.parseFloat(
            window.getComputedStyle(document.documentElement).getPropertyValue('--header-height'),
          );
          const visibleInput = sentinelTop < headerHeight ? 'header' : 'home';
          if (location === visibleInput) return;
          window.requestAnimationFrame(() => {
            const input =
              visibleInput === 'header' ? headerSearchInput.current : homeSearchInput.current;
            input?.focus({ preventScroll: true });
          });
        }}
        inHeader={location === 'header'}
      />
    );
  }

  return (
    <>
      <SiteHeader theme={theme} onToggleTheme={onToggleTheme} searchDocked={searchDocked}>
        {searchControls(headerSearchInput, 'header')}
      </SiteHeader>
      <main className="page-shell">
        <Hero />
        <section className="feed" id="articles-section" aria-labelledby="feed-title">
          <div className="feed-top">
            <div>
              <p className="section-label">THE READING ROOM</p>
              <h2 id="feed-title">
                Find your next perspective<span>.</span>
              </h2>
              <p className="feed-description">
                Follow your curiosity. Choose a topic, or explore them all.
              </p>
            </div>
          </div>
          <div
            className={`controls-home ${searchDocked ? 'is-docked' : ''}`}
            aria-hidden={searchDocked}
          >
            <span ref={dockSentinel} className="search-dock-sentinel" aria-hidden="true" />
            {searchControls(homeSearchInput, 'home')}
          </div>
          <div className="result-bar">
            <div className="result-summary">
              <span className="result-count" role="status" aria-live="polite" aria-atomic="true">
                <strong>{state === 'loading' ? '…' : articles.length}</strong>{' '}
                {articles.length === 1 ? 'article' : 'articles'}
              </span>
              {filtersActive && (
                <button
                  type="button"
                  className="pill-button pill-button--quiet pill-button--small clear-filters"
                  onClick={clearFilters}
                >
                  <Icon name="close" />
                  <span>Clear filters</span>
                </button>
              )}
            </div>
            <div className="sort-control" role="group" aria-label="Sort articles by date">
              {(['newest', 'oldest'] as const).map((order) => (
                <button
                  key={order}
                  type="button"
                  className="sort-option"
                  aria-pressed={sort === order}
                  onClick={() => setSort(order)}
                >
                  <Icon name={order === 'newest' ? 'arrow-down' : 'arrow-up'} />
                  <span>{order === 'newest' ? 'Newest' : 'Oldest'}</span>
                </button>
              ))}
            </div>
          </div>
          {state === 'error' ? (
            <p className="empty" role="alert">
              {error}
            </p>
          ) : state === 'success' && articles.length === 0 ? (
            <div className="empty">
              <h3>No stories found</h3>
              <p>Try a different keyword or topic.</p>
            </div>
          ) : (
            <ArticleGrid articles={articles} busy={state === 'loading'} />
          )}
        </section>
        <SiteFooter theme={theme} />
      </main>
    </>
  );
}
