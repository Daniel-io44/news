import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useArticles } from './useArticles';

function response(status: number, body: string): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
    json: async () => JSON.parse(body),
  } as Response;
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
});
