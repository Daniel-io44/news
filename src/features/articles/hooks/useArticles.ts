import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiResponseError, articlesApi } from '../api';
import type { Article, ArticleCategory, RequestState, SortOrder } from '../types';

const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 15000] as const;
const PAGE_SIZE = 15;

function localDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isRetryableError(reason: unknown): boolean {
  return (
    reason instanceof TypeError || (reason instanceof ApiResponseError && reason.status >= 500)
  );
}

function uniqueArticles(articles: Article[]): Article[] {
  const seen = new Set<string>();
  return articles.filter((article) => {
    if (seen.has(article.id)) return false;
    seen.add(article.id);
    return true;
  });
}

export function useArticles() {
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [categories, setCategories] = useState<ArticleCategory[]>([]);
  const [sort, setSort] = useState<SortOrder>('newest');
  const [date, setDate] = useState(() => localDateString());
  const today = localDateString();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const [result, setResult] = useState<{
    key: string;
    articles: Article[];
    nextOffset: number;
    state: RequestState;
    error: string;
    hasMore: boolean;
    loadingMore: boolean;
    loadMoreError: string;
  } | null>(null);
  const pageRequest = useRef<{ key: string; controller: AbortController } | null>(null);

  useEffect(() => {
    if (query === appliedQuery) return undefined;
    const timer = window.setTimeout(() => setAppliedQuery(query), 200);
    return () => window.clearTimeout(timer);
  }, [query, appliedQuery]);

  const filters = useMemo(
    () => ({ query: appliedQuery, categories, sort, date, timezone }),
    [appliedQuery, categories, sort, date, timezone],
  );
  const requestKey = JSON.stringify(filters);

  useEffect(() => {
    const controller = new AbortController();
    pageRequest.current?.controller.abort();
    pageRequest.current = null;
    let retryTimer: number | undefined;
    let retryCount = 0;

    function loadArticles() {
      articlesApi
        .list(filters, controller.signal, PAGE_SIZE)
        .then((articles) => {
          setResult({
            key: requestKey,
            articles: uniqueArticles(articles),
            nextOffset: articles.length,
            state: 'success',
            error: '',
            hasMore: articles.length === PAGE_SIZE,
            loadingMore: false,
            loadMoreError: '',
          });
        })
        .catch((reason: unknown) => {
          if (controller.signal.aborted) return;
          const error = reason instanceof Error ? reason.message : 'Unable to load articles.';
          if (isRetryableError(reason) && retryCount < RETRY_DELAYS_MS.length) {
            setResult((current) =>
              current?.key === requestKey ? { ...current, state: 'loading', error } : current,
            );
            retryTimer = window.setTimeout(loadArticles, RETRY_DELAYS_MS[retryCount]);
            retryCount += 1;
            return;
          }
          setResult({
            key: requestKey,
            articles: [],
            nextOffset: 0,
            state: 'error',
            error,
            hasMore: false,
            loadingMore: false,
            loadMoreError: '',
          });
        });
    }

    loadArticles();
    return () => {
      controller.abort();
      pageRequest.current?.controller.abort();
      pageRequest.current = null;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [filters, requestKey]);

  const loadMore = useCallback(() => {
    if (
      result?.key !== requestKey ||
      result.state !== 'success' ||
      !result.hasMore ||
      result.loadingMore ||
      pageRequest.current?.key === requestKey
    ) {
      return;
    }

    const controller = new AbortController();
    pageRequest.current = { key: requestKey, controller };
    const offset = result.nextOffset;
    setResult((current) =>
      current?.key === requestKey ? { ...current, loadingMore: true, loadMoreError: '' } : current,
    );

    articlesApi
      .list(filters, controller.signal, PAGE_SIZE, offset)
      .then((nextArticles) => {
        setResult((current) => {
          if (current?.key !== requestKey) return current;
          const existingIds = new Set(current.articles.map((article) => article.id));
          const uniqueNextArticles = nextArticles.filter((article) => {
            if (existingIds.has(article.id)) return false;
            existingIds.add(article.id);
            return true;
          });
          return {
            ...current,
            articles: [...current.articles, ...uniqueNextArticles],
            nextOffset: current.nextOffset + nextArticles.length,
            hasMore: nextArticles.length === PAGE_SIZE,
            loadingMore: false,
            loadMoreError: '',
          };
        });
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        const error = reason instanceof Error ? reason.message : 'Unable to load more articles.';
        setResult((current) =>
          current?.key === requestKey
            ? { ...current, loadingMore: false, loadMoreError: error }
            : current,
        );
      })
      .finally(() => {
        if (pageRequest.current?.controller === controller) pageRequest.current = null;
      });
  }, [filters, requestKey, result]);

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
    setDate(today);
  }, [today]);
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
    date,
    setDate,
    clearDate: () => setDate(''),
    articles: isPending ? [] : (result?.articles ?? []),
    state: isPending ? ('loading' as const) : (result?.state ?? 'loading'),
    error: isPending ? '' : (result?.error ?? ''),
    hasMore: !isPending && (result?.hasMore ?? false),
    loadingMore: !isPending && (result?.loadingMore ?? false),
    loadMoreError: !isPending ? (result?.loadMoreError ?? '') : '',
    loadMore,
    filtersActive: query.length > 0 || categories.length > 0 || (date !== '' && date !== today),
    clearFilters,
  };
}
