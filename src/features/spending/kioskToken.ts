/**
 * Widget token plumbing for the kiosk page.
 * The token travels in the URL hash (never sent to servers or logged by CDNs),
 * is copied into localStorage so a reload without the hash keeps working, and
 * is then removed from the visible URL.
 */

export const KIOSK_TOKEN_STORAGE_KEY = 'cp-spending-widget-token';

/** Kiosk URL for a token. */
export function kioskUrlFor(token: string, origin: string, opts: { compact?: boolean } = {}): string {
  const query = opts.compact ? '?compact=1' : '';
  return `${origin}/kiosk${query}#t=${encodeURIComponent(token)}`;
}

/** Reads `t` from a hash like `#t=abc` (also tolerates `#/t=abc` and extra params). */
export function tokenFromHash(hash: string): string | null {
  const raw = hash.replace(/^#\/?/, '');
  if (!raw) return null;
  const value = new URLSearchParams(raw).get('t');
  return value && value.trim() ? value.trim() : null;
}

export function readStoredKioskToken(): string | null {
  try {
    return window.localStorage.getItem(KIOSK_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeKioskToken(token: string): void {
  try {
    window.localStorage.setItem(KIOSK_TOKEN_STORAGE_KEY, token);
  } catch {
    // Storage blocked: the token works for this page view only.
  }
}

export function clearStoredKioskToken(): void {
  try {
    window.localStorage.removeItem(KIOSK_TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Resolve the token for this page load: a hash token wins (and is persisted);
 * otherwise fall back to the stored one. Removes the hash from the address bar.
 */
export function takeKioskToken(): string | null {
  if (typeof window === 'undefined') return null;
  const fromHash = tokenFromHash(window.location.hash);
  if (fromHash) {
    storeKioskToken(fromHash);
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, '', `${pathname}${search}`);
    return fromHash;
  }
  return readStoredKioskToken();
}
