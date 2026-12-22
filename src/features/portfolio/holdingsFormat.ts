import { maskAmount } from '@/design/amountVisibility';
import { CURRENCY_SYMBOLS } from '@/utils/currency';

/**
 * Money to the whole unit ("C$26,149"), for totals and position values where
 * cents are noise. Masked while amounts are hidden, like `formatCurrency`.
 */
export function wholeMoney(value: number | null | undefined, currency: string): string {
  const rounded = Math.round(Number(value) || 0);
  const symbol = CURRENCY_SYMBOLS[currency] || '$';
  return maskAmount(`${rounded < 0 ? '-' : ''}${symbol}${Math.abs(rounded).toLocaleString('en-US')}`);
}

/** "+C$1,200" / "-C$80" / "C$0". Masked while amounts are hidden. */
export function signedMoney(value: number, currency: string): string {
  return `${Math.round(value) > 0 ? '+' : ''}${wholeMoney(value, currency)}`;
}

/** "12.3%". Percentages are never masked: they reveal no balance. */
export function percent(value: number, decimals = 1): string {
  return `${(Number.isFinite(value) ? value : 0).toFixed(decimals)}%`;
}

/** "+12.3%" / "-4.0%" / "0.0%". */
export function signedPercent(value: number, decimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  const rounded = Number(safe.toFixed(decimals));
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(decimals)}%`;
}

/** Gain / loss text colour; zero stays plain text. */
export function toneClass(value: number | null | undefined): string {
  if (!value) return 'text-cp-text';
  return value > 0 ? 'text-cp-gain' : 'text-cp-loss';
}

/** "A", "A and B", "A, B and C". */
export function listWords(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** "3 holdings left out: cost unknown" / "1 holding left out: cost unknown". */
export function costUnknownNote(count: number): string {
  return `${count} holding${count === 1 ? '' : 's'} left out: cost unknown`;
}
