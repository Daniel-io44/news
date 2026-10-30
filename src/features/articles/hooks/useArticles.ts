import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiResponseError, articlesApi } from '../api';
import type { Article, ArticleCategory, RequestState, SortOrder } from '../types';

const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 15000] as const;

function isRetryableError(reason: unknown): boolean {
  return (
    reason instanceof TypeError || (reason instanceof ApiResponseError && reason.status >= 500)
  );
}

export function useArticles() {
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [categories, setCategories] = useState<ArticleCategory[]>([]);
  const [sort, setSort] = useState<SortOrder>('newest');
  const [result, setResult] = useState<{
    key: string;
    articles: Article[];
    state: RequestState;
    error: string;
  } | null>(null);

  useEffect(() => {
    if (query === appliedQuery) return undefined;
    const timer = window.setTimeout(() => setAppliedQuery(query), 200);
    return () => window.clearTimeout(timer);
  }, [query, appliedQuery]);

  const filters = useMemo(
    () => ({ query: appliedQuery, categories, sort }),
    [appliedQuery, categories, sort],
  );
  const requestKey = JSON.stringify(filters);

  useEffect(() => {
    const controller = new AbortController();
    let retryTimer: number | undefined;
    let retryCount = 0;

    function loadArticles() {
      articlesApi
        .list(filters, controller.signal)
        .then((articles) => {
          setResult({ key: requestKey, articles, state: 'success', error: '' });
        })
        .catch((reason: unknown) => {
          if (controller.signal.aborted) return;
          const error = reason instanceof Error ? reason.message : 'Unable to load articles.';
          if (isRetryableError(reason) && retryCount < RETRY_DELAYS_MS.length) {
            setResult((current) => ({
              key: requestKey,
              articles: current?.articles ?? [],
              state: 'loading',
              error,
            }));
            retryTimer = window.setTimeout(loadArticles, RETRY_DELAYS_MS[retryCount]);
            retryCount += 1;
            return;
          }
          setResult({ key: requestKey, articles: [], state: 'error', error });
        });
    }

    loadArticles();
    return () => {
      controller.abort();
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [filters, requestKey]);

  const applyQuery = useCallback(() => setAppliedQuery(query), [query]);
  const toggleCategory = useCallback(
    (category: ArticleCategory) => {
      setAppliedQuery(query);
      setCategories((current) =>
        current.includes(category)
          ? current.filter((item) => item !== category)
          : [...current, category],
      );
    },
    [query],
  );
  const selectAllCategories = useCallback(() => {
    setAppliedQuery(query);
    setCategories([]);
  }, [query]);
  const clearFilters = useCallback(() => {
    setQuery('');
    setAppliedQuery('');
    setCategories([]);
  }, []);
  const isPending = result?.key !== requestKey;

  return {
    query,
    setQuery,
    applyQuery,
    categories,
    toggleCategory,
    selectAllCategories,
    sort,
    setSort,
    articles: result?.articles ?? [],
    state: isPending ? ('loading' as const) : result.state,
    error: isPending ? '' : (result?.error ?? ''),
    filtersActive: query.length > 0 || categories.length > 0,
    clearFilters,
  };
}
