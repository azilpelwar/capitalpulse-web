import { formatCurrency } from '@/utils/formatters';

/** Below this size cents still matter; above it the Overview prints whole amounts. */
const WHOLE_FROM = 100;

/**
 * Money for the Overview: whole amounts from 100 up ("C$312,480"), cents below.
 * Goes through the shared `formatCurrency`, so "hide amounts" masks it.
 */
export function formatMoney(value: number | null | undefined, currency: string): string {
  const amount = Number.isFinite(value) ? (value as number) : 0;
  if (Math.abs(amount) < WHOLE_FROM) return formatCurrency(amount, currency);
  return formatCurrency(Math.round(amount), currency).replace(/\.00(?!\d)/, '');
}

/** Money with an explicit sign for gains and losses: "+C$1,184", "−C$940". */
export function formatSignedMoney(value: number | null | undefined, currency: string): string {
  const amount = Number.isFinite(value) ? (value as number) : 0;
  const body = formatMoney(Math.abs(amount), currency);
  if (amount > 0) return `+${body}`;
  if (amount < 0) return `−${body}`;
  return body;
}

/** "+2.9%", "−1.8%", "0.0%". Percentages are never masked: they reveal no balance. */
export function formatSignedPercent(value: number | null | undefined, decimals = 1): string {
  const percent = Number.isFinite(value) ? (value as number) : 0;
  const body = `${Math.abs(percent).toFixed(decimals)}%`;
  if (percent > 0) return `+${body}`;
  if (percent < 0) return `−${body}`;
  return body;
}

/** Share of a whole: "11.2%", and "<0.1%" for a sliver that would round to zero. */
export function formatShare(value: number | null | undefined): string {
  const percent = Number.isFinite(value) ? (value as number) : 0;
  if (percent > 0 && percent < 0.1) return '<0.1%';
  return `${percent.toFixed(1)}%`;
}

/** Tailwind text colour for a gain / loss number; neutral at zero. */
export function gainLossClass(value: number | null | undefined): string {
  if (!Number.isFinite(value) || value === 0) return 'text-cp-text';
  return (value as number) > 0 ? 'text-cp-gain' : 'text-cp-loss';
}

/** "Dec 21, 2026" for a YYYY-MM-DD, on that calendar day (no UTC shift). */
export function formatDay(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/** One line under the movers for each period. */
export const MOVERS_HINT = {
  today: 'Largest moves today, by amount.',
  month: 'Largest moves over the last month at today\u2019s holdings, by amount.',
  all: 'Largest unrealized gains and losses since you bought.',
} as const;
