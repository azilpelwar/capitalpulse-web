import { isApiError } from '@/lib/api/errors';

/**
 * Our API's own 4xx messages are written for users (e.g. "This PDF is
 * password-protected…"); the body is `{ error: { code, message } }`.
 * Anything else (5xx, network, unexpected) gets the fixed fallback so raw
 * error text never reaches the page.
 */
export function friendlyError(e: unknown, fallback: string): string {
  const status = isApiError(e) ? (e.status ?? 0) : 0;
  if (status >= 400 && status < 500 && status !== 401 && status !== 403) {
    const err = (isApiError(e) ? (e.body as { error?: { message?: unknown } } | undefined) : undefined)?.error;
    if (typeof err?.message === 'string' && err.message.trim()) return err.message;
  }
  return fallback;
}
