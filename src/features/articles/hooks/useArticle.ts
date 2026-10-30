import { useEffect, useState } from 'react';
import { articlesApi } from '../api';
import type { Article, RequestState } from '../types';

export function useArticle(id: string) {
  const [result, setResult] = useState<{
    id: string;
    article: Article | null;
    state: RequestState;
    error: string;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    articlesApi
      .get(id, controller.signal)
      .then((article) => {
        setResult({ id, article, state: 'success', error: '' });
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setResult({
          id,
          article: null,
          state: 'error',
          error: reason instanceof Error ? reason.message : 'Unable to load this article.',
        });
      });
    return () => controller.abort();
  }, [id]);

  if (!result || result.id !== id) {
    return { article: null, state: 'loading' as const, error: '' };
  }
  return result;
}
