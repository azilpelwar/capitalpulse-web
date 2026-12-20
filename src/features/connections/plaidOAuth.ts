/**
 * Plaid OAuth return (mobile browsers).
 *
 * Banks such as RBC sign you in on their own site. On a phone, Plaid Link
 * leaves capitalpulse.app for the bank and the bank sends the browser back to
 * the redirect URI (https://capitalpulse.app/connections?oauth_state_id=…).
 * That is a fresh page load, so Link must be reopened with the SAME link token
 * plus `receivedRedirectUri`. We keep the token here between the two loads.
 *
 * localStorage, not sessionStorage: some phones return from the bank's app in a
 * new tab. Link tokens expire after 4 hours; we drop ours sooner.
 */
export type PlaidLinkPurpose = 'investments' | 'spending';

export interface PendingPlaidLink {
  linkToken: string;
  purpose: PlaidLinkPurpose;
  savedAt: number;
}

const STORAGE_KEY = 'cp.plaid.pendingLink';
export const PENDING_LINK_MAX_AGE_MS = 30 * 60 * 1000;

/** Query parameter Plaid appends to the redirect URI on the way back from the bank. */
export const OAUTH_STATE_PARAM = 'oauth_state_id';

export function savePendingPlaidLink(linkToken: string, purpose: PlaidLinkPurpose, now = Date.now()): void {
  try {
    const value: PendingPlaidLink = { linkToken, purpose, savedAt: now };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Storage can be blocked (private mode). Desktop linking still works without it.
  }
}

export function loadPendingPlaidLink(now = Date.now()): PendingPlaidLink | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingPlaidLink>;
    if (
      typeof parsed.linkToken !== 'string' ||
      (parsed.purpose !== 'investments' && parsed.purpose !== 'spending') ||
      typeof parsed.savedAt !== 'number' ||
      now - parsed.savedAt > PENDING_LINK_MAX_AGE_MS
    ) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return { linkToken: parsed.linkToken, purpose: parsed.purpose, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export function clearPendingPlaidLink(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isPlaidOAuthReturn(params: URLSearchParams): boolean {
  return params.has(OAUTH_STATE_PARAM);
}
