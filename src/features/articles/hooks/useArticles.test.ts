import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useArticles } from './useArticles';
import type { Article } from '../types';

function response(status: number, body: string): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
    json: async () => JSON.parse(body),
  } as Response;
}

function article(index: number): Article {
  return {
    id: `yahoo-${index}`,
    source: 'yahoo',
    title: `Technology markets update ${index}`,
    publisher: 'Yahoo Finance',
    categories: ['Tech'],
    summary: 'A market summary.',
    publishedAt: `2026-10-${String((index % 28) + 1).padStart(2, '0')}T12:00:00Z`,
    sourceUrl: `https://finance.yahoo.com/news/${index}`,
  };
}

describe('useArticles', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('retries temporary API errors and loads articles when the API recovers', async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(502, 'proxy unavailable'))
      .mockResolvedValueOnce(response(200, '[]'));
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useArticles());
    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.state).toBe('loading');
    expect(fetchMock).toHaveBeenCalledOnce();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(result.current.state).toBe('success');
    expect(result.current.articles).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry client errors', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue(response(400, 'invalid query'));
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useArticles());
    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.state).toBe('error');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('initially requests the local current date and lets the date filter change', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, '[]'));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useArticles());

    await act(async () => {
      await Promise.resolve();
    });

    const firstRequest = fetchMock.mock.calls[0];
    if (!firstRequest) throw new Error('initial article request was not made');
    const currentURL = new URL(firstRequest[0] as string, window.location.origin);
    const today = new Date();
    const expectedDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    expect(currentURL.searchParams.get('date')).toBe(expectedDate);
    expect(currentURL.searchParams.get('timezone')).toBe(
      Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    );

    await act(async () => {
      result.current.setDate('2026-10-30');
      await Promise.resolve();
    });
    expect(result.current.date).toBe('2026-10-30');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const selectedRequest = fetchMock.mock.calls[1];
    if (!selectedRequest) throw new Error('updated article request was not made');
    const selectedURL = new URL(selectedRequest[0] as string, window.location.origin);
    expect(selectedURL.searchParams.get('date')).toBe('2026-10-30');
  });

  it('loads the first 15 articles, then appends the next page on demand', async () => {
    const firstPage = Array.from({ length: 15 }, (_, index) => article(index));
    const secondPage = Array.from({ length: 3 }, (_, index) => article(index + 15));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(200, JSON.stringify(firstPage)))
      .mockResolvedValueOnce(response(200, JSON.stringify(secondPage)));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useArticles());

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.articles).toHaveLength(15);
    expect(result.current.hasMore).toBe(true);
    const firstRequest = new URL(fetchMock.mock.calls[0]?.[0] as string, window.location.origin);
    expect(firstRequest.searchParams.get('limit')).toBe('15');
    expect(firstRequest.searchParams.get('offset')).toBe('0');

    await act(async () => {
      result.current.loadMore();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.articles.map((item) => item.id)).toEqual(
      Array.from({ length: 18 }, (_, index) => `yahoo-${index}`),
    );
    expect(result.current.hasMore).toBe(false);
    const nextRequest = new URL(fetchMock.mock.calls[1]?.[0] as string, window.location.origin);
    expect(nextRequest.searchParams.get('limit')).toBe('15');
    expect(nextRequest.searchParams.get('offset')).toBe('15');
  });

  it('deduplicates repeated article IDs without shifting the server page offset', async () => {
    const firstPage = Array.from({ length: 15 }, (_, index) => article(index));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        response(200, JSON.stringify([...firstPage.slice(0, 14), firstPage[0]])),
      )
      .mockResolvedValueOnce(response(200, JSON.stringify([firstPage[1], article(15)])));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useArticles());

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.articles).toHaveLength(14);
    await act(async () => {
      result.current.loadMore();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.articles).toHaveLength(15);
    expect(new Set(result.current.articles.map((item) => item.id)).size).toBe(15);
    expect(result.current.hasMore).toBe(false);
    const nextRequest = new URL(fetchMock.mock.calls[1]?.[0] as string, window.location.origin);
    expect(nextRequest.searchParams.get('offset')).toBe('15');
  });

  it('keeps loaded articles and allows retry after a next-page error', async () => {
    const firstPage = Array.from({ length: 15 }, (_, index) => article(index));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(200, JSON.stringify(firstPage)))
      .mockResolvedValueOnce(response(503, 'temporarily unavailable'))
      .mockResolvedValueOnce(response(200, JSON.stringify([article(15)])));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useArticles());

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    await act(async () => {
      result.current.loadMore();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.articles).toHaveLength(15);
    expect(result.current.loadMoreError).toContain('temporarily unavailable');

    await act(async () => {
      result.current.loadMore();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.articles).toHaveLength(16);
    expect(result.current.loadMoreError).toBe('');
  });
});
