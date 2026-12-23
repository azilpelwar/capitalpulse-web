// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearTokenCache, handleApiError } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/errors';

const refused = (status: number) => new ApiError('Refused', { status, details: null, body: undefined });
const getToken = vi.fn();
let hrefBefore: string;
let navigations: number;

function setClerk(session: unknown) {
  (window as unknown as { Clerk: unknown }).Clerk = { session };
}

describe('handleApiError', () => {
  beforeEach(() => {
    clearTokenCache();
    getToken.mockReset().mockResolvedValue('new.token.value');
    setClerk({ getToken });
    hrefBefore = window.location.href;
    navigations = 0;
    // jsdom reports a real navigation as a "not implemented" console error.
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      if (String(args[0]).includes('navigation')) navigations += 1;
    });
  });

  afterEach(() => {
    expect(window.location.href).toBe(hrefBefore);
    expect(navigations).toBe(0);
    vi.restoreAllMocks();
    delete (window as unknown as { Clerk?: unknown }).Clerk;
  });

  it('retries once with a new token', async () => {
    const retry = vi.fn().mockResolvedValue('ok');
    await expect(handleApiError(refused(401), retry)).resolves.toBe('ok');
    expect(getToken).toHaveBeenCalledWith({ skipCache: true });
    expect(retry).toHaveBeenCalledTimes(1);
  });

  // The Overview reload loop: one refused route sent a signed-in user to /login and back, for ever.
  it.each([401, 403])('a request still refused with %i fails alone and stays on the page', async (status) => {
    const again = refused(status);
    const retry = vi.fn().mockRejectedValue(again);
    await expect(handleApiError(refused(status), retry)).rejects.toBe(again);
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('several requests refused together share one refresh and fail alone', async () => {
    const results = await Promise.allSettled([
      handleApiError(refused(403), () => Promise.reject(refused(403))),
      handleApiError(refused(403), () => Promise.resolve('ok')),
    ]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled']);
    expect(getToken).toHaveBeenCalledTimes(1);
  });

  it('keeps the original error when Clerk cannot be reached', async () => {
    getToken.mockRejectedValue(new Error('network'));
    const error = refused(401);
    const retry = vi.fn();
    await expect(handleApiError(error, retry)).rejects.toBe(error);
    expect(retry).not.toHaveBeenCalled();
  });

  it('says the session expired when there is none', async () => {
    setClerk(null);
    await expect(handleApiError(refused(401), vi.fn())).rejects.toThrow('Session expired');
  });

  it('passes other errors through without a refresh', async () => {
    const error = refused(500);
    await expect(handleApiError(error, vi.fn())).rejects.toBe(error);
    expect(getToken).not.toHaveBeenCalled();
  });
});
