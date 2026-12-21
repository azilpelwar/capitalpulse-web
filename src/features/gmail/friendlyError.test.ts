import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import { friendlyError } from './friendlyError';

describe('friendlyError', () => {
  it('shows our own 4xx message', () => {
    const e = new ApiError('x', { status: 422, body: { error: { code: 'PDF_PASSWORD', message: 'Unlock the PDF.' } } });
    expect(friendlyError(e, 'fallback')).toBe('Unlock the PDF.');
  });

  it('hides 5xx, auth, network and unexpected errors', () => {
    expect(friendlyError(new ApiError('boom', { status: 500, body: { error: { message: 'SQL detail' } } }), 'fallback')).toBe('fallback');
    expect(friendlyError(new ApiError('no', { status: 401, body: { error: { message: 'Unauthorized' } } }), 'fallback')).toBe('fallback');
    expect(friendlyError(new Error('Network error: https://internal.example'), 'fallback')).toBe('fallback');
    expect(friendlyError(new ApiError('x', { status: 400, body: { error: 'flat' } }), 'fallback')).toBe('fallback');
  });
});
