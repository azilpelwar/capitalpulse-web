/**
 * Money and time formatting for the spending dashboard.
 * Money always uses the summary's own currency; never mixes currencies.
 */

import { maskAmount } from '@/design/amountVisibility';

export interface MoneyFormatOptions {
  /** Drop cents (kiosk / big numbers). */
  whole?: boolean;
  /** Prefix a + for positive values (deltas). */
  signed?: boolean;
  locale?: string;
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function moneyFormatter(currency: string, whole: boolean, signed: boolean, locale?: string) {
  const key = `${locale ?? ''}|${currency}|${whole}|${signed}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
      signDisplay: signed ? 'exceptZero' : 'auto',
    });
    formatterCache.set(key, formatter);
  }
  return formatter;
}

export function formatMoney(
  amount: number,
  currency: string,
  options: MoneyFormatOptions = {},
): string {
  const { whole = false, signed = false, locale } = options;
  const value = Number.isFinite(amount) ? amount : 0;
  try {
    return maskAmount(moneyFormatter(currency, whole, signed, locale).format(value));
  } catch {
    // Unknown currency code: fall back to a plain number + code.
    const digits = whole ? 0 : 2;
    const sign = signed && value > 0 ? '+' : '';
    return maskAmount(`${sign}${value.toFixed(digits)} ${currency}`);
  }
}

/** Minutes between an ISO timestamp and `now` (ms); null when unparseable. */
export function minutesSince(iso: string | null | undefined, now: number): number | null {
  if (!iso) return null;
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return null;
  return Math.max(0, Math.floor((now - then) / 60000));
}

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
export function formatAgo(iso: string | null | undefined, now: number): string {
  const minutes = minutesSince(iso, now);
  if (minutes === null) return 'never';
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} days ago`;
}

/** "today", "yesterday", "3 days ago" for a calendar day; `today` is YYYY-MM-DD too. */
export function formatDayAgo(day: string, today: string): string {
  const days = Math.round((Date.parse(today) - Date.parse(day.slice(0, 10))) / 86_400_000);
  if (Number.isNaN(days)) return day;
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

/** Short date for a YYYY-MM-DD or ISO string, e.g. "Dec 14". */
export function formatShortDate(value: string, locale?: string): string {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  // Date-only strings are calendar days; format them in UTC so they don't shift.
  const date = new Date(dateOnly ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    ...(dateOnly ? { timeZone: 'UTC' } : {}),
  }).format(date);
}

/** Month-to-date vs the same point last month, as a sentence fragment. */
export function formatMonthDelta(
  current: number,
  previous: number | null,
  currency: string,
): { text: string; direction: 'more' | 'less' | 'same' } | null {
  if (previous === null || !Number.isFinite(previous)) return null;
  const diff = current - previous;
  if (Math.abs(diff) < 0.005) return { text: 'Same as this point last month', direction: 'same' };
  const amount = formatMoney(Math.abs(diff), currency, { whole: true });
  return diff > 0
    ? { text: `${amount} more than this point last month`, direction: 'more' }
    : { text: `${amount} less than this point last month`, direction: 'less' };
}

/** The browser's IANA time zone, used for "today" and "this month". */
export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** "December 2026 so far"; the API's label may or may not end in "so far" already. */
export function monthSoFarLabel(label: string): string {
  return `${label.replace(/\s+so far$/i, '')} so far`;
}

/**
 * Merchant name for display. Some banks send "?" (or the replacement character)
 * where the name had a curly apostrophe: "QUEEN?S", "O?NEIL". Only places where
 * English or French spelling puts an apostrophe are changed. Never send the
 * result back to the API: rows are matched on the name as the bank wrote it.
 */
export function displayMerchant(merchant: string): string {
  return merchant
    .replace(/(\p{L})[?\uFFFD](?=(?:s|t|ll|re|ve)(?!\p{L}))/giu, "$1'")
    .replace(/(?<!\p{L})(o(?=.\p{L})|[dl](?=.[aeiouh]))[?\uFFFD]/giu, "$1'");
}
