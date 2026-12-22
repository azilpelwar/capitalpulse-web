import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';

const apiRequest = vi.fn();
vi.mock('@/lib/api/client', () => ({ apiRequest: (...args: unknown[]) => apiRequest(...args) }));

import {
  accountErrorCode,
  accountErrorMessage,
  deleteAccount,
  exportAccount,
  exportFileName,
} from '@/services/account';

const apiError = (status: number | undefined, code?: string) =>
  new ApiError('raw server text', { status, body: code ? { error: { code, message: 'raw' }, requestId: 'r1' } : undefined });

beforeEach(() => apiRequest.mockReset());

describe('deleteAccount', () => {
  it('always sends the confirmation word and only the optional fields that were given', async () => {
    apiRequest.mockResolvedValue({ deleted: true, identityDeleted: true });
    await deleteAccount();
    expect(apiRequest).toHaveBeenCalledWith(
      '/account/delete',
      expect.objectContaining({ method: 'POST', body: { confirm: 'DELETE' } }),
    );

    await deleteAccount({ reason: 'privacy_concerns', comment: '  too much  ' });
    expect(apiRequest).toHaveBeenLastCalledWith(
      '/account/delete',
      expect.objectContaining({ body: { confirm: 'DELETE', reason: 'privacy_concerns', comment: 'too much' } }),
    );
  });

  it('cuts the comment to 500 characters and drops a blank one', async () => {
    apiRequest.mockResolvedValue({ deleted: true, identityDeleted: true });
    await deleteAccount({ comment: 'x'.repeat(700) });
    expect((apiRequest.mock.calls[0]![1] as { body: { comment: string } }).body.comment).toHaveLength(500);
    await deleteAccount({ comment: '   ' });
    expect((apiRequest.mock.calls[1]![1] as { body: object }).body).toEqual({ confirm: 'DELETE' });
  });

  it('rejects an answer that does not say deleted', async () => {
    apiRequest.mockResolvedValue({});
    await expect(deleteAccount()).rejects.toThrow();
  });
});

describe('exportAccount', () => {
  it('returns the document and rejects an empty answer', async () => {
    apiRequest.mockResolvedValueOnce({ version: 1 });
    await expect(exportAccount()).resolves.toEqual({ version: 1 });
    expect(apiRequest).toHaveBeenCalledWith('/account/export', expect.anything());
    apiRequest.mockResolvedValueOnce(null);
    await expect(exportAccount()).rejects.toThrow();
  });
});

describe('account error messages', () => {
  it('reads the nested error code', () => {
    expect(accountErrorCode(apiError(503, 'ACCOUNT_DELETE_UNAVAILABLE'))).toBe('ACCOUNT_DELETE_UNAVAILABLE');
    expect(accountErrorCode(apiError(500))).toBeNull();
    expect(accountErrorCode(new Error('x'))).toBeNull();
  });

  it('never shows the raw server text and says nothing was deleted', () => {
    for (const error of [apiError(503, 'ACCOUNT_DELETE_UNAVAILABLE'), apiError(404), apiError(401), apiError(400), apiError(500)]) {
      const message = accountErrorMessage(error, 'delete');
      expect(message).not.toContain('raw');
      expect(message).toMatch(/nothing was deleted/i);
    }
    expect(accountErrorMessage(apiError(503), 'delete')).toMatch(/not available right now/i);
    expect(accountErrorMessage(apiError(404), 'delete')).toMatch(/not available yet/i);
    expect(accountErrorMessage(new TypeError('Failed to fetch'), 'delete')).toMatch(/couldn't reach/i);
  });

  it('has its own export messages', () => {
    expect(accountErrorMessage(apiError(404), 'export')).toMatch(/not available yet/i);
    expect(accountErrorMessage(apiError(413), 'export')).toMatch(/too large/i);
    expect(accountErrorMessage(apiError(500), 'export')).toMatch(/didn't finish/i);
    expect(accountErrorMessage(new TypeError('x'), 'export')).toMatch(/couldn't reach/i);
  });
});

describe('exportFileName', () => {
  it('is dated in local time', () => {
    expect(exportFileName(new Date(2026, 0, 5))).toBe('capitalpulse-export-2026-01-05.json');
  });
});
