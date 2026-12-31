/**
 * What the Overview works out from the period and its review. Pure; no money
 * is formatted here.
 */
import type { SpendingReview, StatementHole } from '@/features/spending/periodContract';
import { bucketDaily, daysBetween, type ChartBucket, type ChartUnit, type SpendingView } from '@/features/spending/spendingView';

/** A statement is not late before a month and a few days have passed since the last one. */
const NOT_DUE_DAYS = 35;

/** Statements to ask for: a hole between two, or one that should be there by now. */
export function lateStatements(holes: readonly StatementHole[]): StatementHole[] {
  return holes.filter((h) => !h.dormant && (h.kind === 'gap' || (h.kind === 'after_last' && daysBetween(h.from, h.to) > NOT_DUE_DAYS)));
}

/** The rest of the uncovered days: worth saying, nothing to do about them. */
export function otherHoles(holes: readonly StatementHole[]): StatementHole[] {
  const late = new Set(lateStatements(holes));
  return holes.filter((h) => !late.has(h));
}

/** Why the period can't be compared with the one before it; null when it can. */
export function noComparison(view: SpendingView, review: SpendingReview | null): 'history' | 'statements' | 'rates' | null {
  if (view.mode === 'legacy') return null;
  if (!view.previous || view.previous.coverage !== 'full' || view.previousSpend === null) return 'history';
  if (review && (review.missingStatements.some((h) => !h.dormant) || !review.compareComplete)) return 'statements';
  if (view.ratesMissing) return 'rates';
  return null;
}

/** Percent of a whole, without "0%" for something that is there. */
export function percent(part: number, whole: number): string {
  if (!(whole > 0)) return '0%';
  const p = (part / whole) * 100;
  return p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%`;
}

/** Whole percents of parts that make up a whole, adding up to exactly 100. */
export function percents(parts: readonly number[]): string[] {
  const whole = parts.reduce((sum, p) => sum + p, 0);
  if (!(whole > 0)) return parts.map(() => '0%');
  const exact = parts.map((p) => (p / whole) * 100);
  const result = exact.map(Math.floor);
  const order = exact.map((_, i) => i).sort((a, b) => (exact[b] ?? 0) % 1 - ((exact[a] ?? 0) % 1));
  const short = 100 - result.reduce((sum, p) => sum + p, 0);
  for (const i of order.slice(0, short)) result[i] = (result[i] ?? 0) + 1;
  return result.map((p, i) => (p === 0 && (exact[i] ?? 0) > 0 ? '<1%' : `${p}%`));
}

export interface Split {
  spent: number;
  invested: number;
  kept: number;
  /** Invested out of money that was there before. */
  investedFromBefore: number;
}

/** Where the income went. The parts add up to `earned`, whatever was spent. */
export function splitIncome(earned: number, spent: number, invested: number): Split {
  const used = Math.min(Math.max(spent, 0), earned);
  const left = earned - used;
  const put = Math.min(Math.max(invested, 0), left);
  return { spent: used, invested: put, kept: left - put, investedFromBefore: Math.max(invested, 0) - put };
}

export function trendUnits(dayCount: number): ChartUnit[] {
  const units: ChartUnit[] = [];
  if (dayCount <= 92) units.push('day');
  if (dayCount >= 14 && dayCount <= 400) units.push('week');
  if (dayCount >= 60) units.push('month');
  return units.length > 0 ? units : ['day'];
}

export function defaultTrendUnit(dayCount: number): ChartUnit {
  if (dayCount <= 31) return 'day';
  return dayCount <= 120 ? 'week' : 'month';
}

export interface TrendBar extends ChartBucket {
  /** Income of the bar; null when it isn't drawn. */
  compare: number | null;
  /** A statement is missing in it. */
  partial: boolean;
  /** A whole week or month with everything in it: fit for an average. */
  whole: boolean;
}

export interface Trend {
  bars: TrendBar[];
  /** Payments that repeat, left out of the bars by day and week. */
  regular: number;
  /** Averages over the whole bars; null when they are fewer than half. */
  typical: { spent: number; income: number | null } | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const mean = (values: readonly number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
const lastDay = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 10);

/**
 * Bars of the trend. By day and week a rent payment or a pay day would flatten
 * everything else, so payments that repeat are left out and income is not
 * drawn; by month both are in.
 */
export function buildTrend(
  view: SpendingView,
  unit: ChartUnit,
  regularKeys: ReadonlySet<string>,
  holes: readonly StatementHole[],
  locale?: string,
): Trend {
  const byMonth = unit === 'month';
  const regular = new Map<string, number>();
  // Taking them out needs every purchase of the range.
  if (!byMonth && !view.transactionsPartial) {
    for (const tx of view.transactions) {
      if (regularKeys.has(tx.merchantKey)) regular.set(tx.date, (regular.get(tx.date) ?? 0) + tx.amount);
    }
  }
  const income = new Map<string, number>();
  for (const row of view.moneyIn?.rows ?? []) income.set(row.date, (income.get(row.date) ?? 0) + row.amount);
  const daily = view.daily.map((d) => ({ date: d.date, total: d.total - (regular.get(d.date) ?? 0) }));
  const earned = byMonth ? view.daily.map((d) => ({ date: d.date, total: income.get(d.date) ?? 0 })) : null;
  const buckets = bucketDaily(daily, earned, unit, locale);
  const end = view.daily[view.daily.length - 1]?.date ?? '';
  const bars = buckets.map((bucket, i) => {
    const next = buckets[i + 1]?.key;
    const to = next ? new Date(Date.parse(`${next}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) : end;
    const partial = holes.some((h) => !h.dormant && h.from <= to && h.to >= bucket.key);
    const full = unit === 'day' || (unit === 'week' ? daysBetween(bucket.key, to) === 7 : bucket.key.endsWith('-01') && to === lastDay(to));
    return { ...bucket, partial, whole: full && !partial };
  });
  const whole = bars.filter((b) => b.whole);
  // A few whole bars out of many are not typical of them.
  const enough = whole.length > 0 && whole.length * 2 >= bars.length;
  return {
    bars,
    regular: round2([...regular.values()].reduce((sum, v) => sum + v, 0)),
    typical: enough ? { spent: mean(whole.map((b) => b.value)), income: byMonth ? mean(whole.map((b) => b.compare ?? 0)) : null } : null,
  };
}
