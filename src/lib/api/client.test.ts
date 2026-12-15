import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getAuthHeaders = vi.fn();
const handleApiError = vi.fn();

vi.mock('@/lib/api/auth', () => ({
  getAuthHeaders: (...args: unknown[]) => getAuthHeaders(...args),
  handleApiError: (...args: unknown[]) => handleApiError(...args),
}));

import { API_CONFIG, apiRequest } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('apiRequest', () => {
  const originalBase = API_CONFIG.BASE_URL;
  const fetchMock = vi.fn();

  beforeEach(() => {
    API_CONFIG.BASE_URL = 'https://api.example.com';
    fetchMock.mockReset();
    getAuthHeaders.mockReset();
    handleApiError.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    getAuthHeaders.mockResolvedValue({
      Authorization: 'Bearer test-token',
      'Content-Type': 'application/json',
    });
  });

  afterEach(() => {
    API_CONFIG.BASE_URL = originalBase;
    vi.unstubAllGlobals();
  });

  it('sends the Clerk auth headers by default (unchanged behaviour)', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));

    const result = await apiRequest<{ ok: boolean }>('/things', {
      query: { a: 1, skip: undefined },
      fallbackMessage: 'Failed',
    });

    expect(result).toEqual({ ok: true });
    expect(getAuthHeaders).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.com/things?a=1');
    expect(init.headers).toEqual({
      Authorization: 'Bearer test-token',
      'Content-Type': 'application/json',
    });
  });

  it('routes auth failures through handleApiError for the single retry', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: 'expired' }, 401));
    handleApiError.mockResolvedValue({ retried: true });

    const result = await apiRequest('/things', { fallbackMessage: 'Failed' });

    expect(result).toEqual({ retried: true });
    expect(handleApiError).toHaveBeenCalledTimes(1);
    expect(handleApiError.mock.calls[0]?.[0]).toBeInstanceOf(ApiError);
  });

  it('merges extra headers over the auth headers', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));

    await apiRequest('/things', {
      fallbackMessage: 'Failed',
      extraHeaders: { 'X-Extra': 'yes' },
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toEqual({
      Authorization: 'Bearer test-token',
      'Content-Type': 'application/json',
      'X-Extra': 'yes',
    });
  });

  it('skipAuth sends no Authorization header and does not retry on 401', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ message: 'nope' }, 401));

    await expect(
      apiRequest('/spending/widget', {
        fallbackMessage: 'Failed',
        skipAuth: true,
        extraHeaders: { 'X-Widget-Token': 'tok_example' },
      }),
    ).rejects.toMatchObject({ status: 401 });

    expect(getAuthHeaders).not.toHaveBeenCalled();
    expect(handleApiError).not.toHaveBeenCalled();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toEqual({ 'X-Widget-Token': 'tok_example' });
  });
});
