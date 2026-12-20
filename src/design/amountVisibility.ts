/**
 * "Hide amounts" privacy mode, like banking apps' eye toggle.
 *
 * Masking happens in the shared money formatters (formatCurrency, formatMoney,
 * formatChartMoney, chart axis formatters), so every screen that formats money
 * through them is covered without per-component changes. Percentages stay
 * visible; they reveal no balance.
 *
 * The choice is stored per device in localStorage and mirrored to
 * <html data-amounts-hidden> for CSS. Components re-render through
 * `useAmountsHidden()`; canvas charts listen for `cp-amountschange`.
 */
export const AMOUNTS_STORAGE_KEY = 'cp-hide-amounts';
export const AMOUNTS_ATTRIBUTE = 'data-amounts-hidden';
export const AMOUNTS_EVENT = 'cp-amountschange';

/** What a hidden number shows instead of its digits. */
export const AMOUNT_MASK = '••••';

function readStored(): boolean {
  try {
    return window.localStorage.getItem(AMOUNTS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

let hidden = typeof window !== 'undefined' ? readStored() : false;
const listeners = new Set<() => void>();

function syncDocument(): void {
  if (typeof document === 'undefined') return;
  if (hidden) document.documentElement.setAttribute(AMOUNTS_ATTRIBUTE, 'true');
  else document.documentElement.removeAttribute(AMOUNTS_ATTRIBUTE);
}
syncDocument();

export function isAmountsHidden(): boolean {
  return hidden;
}

export function setAmountsHidden(next: boolean): void {
  if (next === hidden) return;
  hidden = next;
  try {
    if (next) window.localStorage.setItem(AMOUNTS_STORAGE_KEY, '1');
    else window.localStorage.removeItem(AMOUNTS_STORAGE_KEY);
  } catch {
    // Blocked storage: the choice lasts for this page view only.
  }
  syncDocument();
  listeners.forEach((listener) => listener());
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<boolean>(AMOUNTS_EVENT, { detail: next }));
  }
}

export function toggleAmountsHidden(): void {
  setAmountsHidden(!hidden);
}

export function subscribeToAmountsHidden(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Replace the digits of an already formatted amount with the mask, keeping the
 * sign, currency symbol and code: "-C$1,234.50" -> "-C$••••", "12.50 USD" -> "•••• USD".
 * Returns the input unchanged while amounts are visible.
 */
export function maskAmount(formatted: string): string {
  if (!hidden) return formatted;
  return formatted.replace(/\d(?:[\d.,\s\u00a0\u202f]*\d)?(?:Cr|[KMBTLk])?/g, AMOUNT_MASK);
}
