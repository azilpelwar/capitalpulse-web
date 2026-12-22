/**
 * "Your account was deleted" hand-off: the Settings page sets it just before
 * signing out, and the notice on whatever page comes next shows it once.
 * Kept in sessionStorage so it survives the reload Clerk does on sign-out.
 */
export const ACCOUNT_DELETED_KEY = 'cp-account-deleted';
export const ACCOUNT_DELETED_EVENT = 'cp-account-deleted';
/** After this long the note is stale and is not shown. */
export const ACCOUNT_DELETED_TTL_MS = 2 * 60 * 1000;

export interface AccountDeletedNote {
  at: number;
  /** false: data is gone, the sign-in is still being removed. */
  identityDeleted: boolean;
}

export function announceAccountDeleted(identityDeleted: boolean): void {
  const note: AccountDeletedNote = { at: Date.now(), identityDeleted };
  try {
    window.sessionStorage.setItem(ACCOUNT_DELETED_KEY, JSON.stringify(note));
  } catch {
    // Blocked storage: the event below still reaches a mounted notice.
  }
  window.dispatchEvent(new CustomEvent<AccountDeletedNote>(ACCOUNT_DELETED_EVENT, { detail: note }));
}

export function readAccountDeleted(now: number = Date.now()): AccountDeletedNote | null {
  try {
    const raw = window.sessionStorage.getItem(ACCOUNT_DELETED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AccountDeletedNote>;
    if (typeof parsed.at !== 'number' || now - parsed.at > ACCOUNT_DELETED_TTL_MS) {
      window.sessionStorage.removeItem(ACCOUNT_DELETED_KEY);
      return null;
    }
    return { at: parsed.at, identityDeleted: parsed.identityDeleted !== false };
  } catch {
    return null;
  }
}

export function clearAccountDeleted(): void {
  try {
    window.sessionStorage.removeItem(ACCOUNT_DELETED_KEY);
  } catch {
    // nothing to clear
  }
}
