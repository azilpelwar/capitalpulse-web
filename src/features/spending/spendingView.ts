/**
 * One shape for the Spending page to draw, built either from
 * `GET /spending/period` (any date range, with a comparison) or, when that
 * endpoint is not deployed, from the older `GET /spending/summary` (this
 * month only, no comparison per category, the latest purchases only).
 *
 * Pure functions: no formatting of money here (that stays in the components,
 * through the masking formatters).
 */
import type { SpendingSummary } from '@/features/spending/contract';
import { CATEGORY_META, isSpendingCategory } from '@/features/spending/categories';
import { formatShortDate, monthSoFarLabel } from '@/features/spending/format';
import type {
  CustomCategoryLabel,
  DateRange,
  PeriodCategoryTotal,
  PeriodMerchantTotal,
  PeriodPreset,
  PeriodSelection,
  PeriodTransaction,
  SpendingPeriod,
} from '@/features/spending/periodContract';

export interface DayTotal {
  date: string;
  total: number;
}

export interface MoneyInView {
  total: number;
  count: number;
  rows: { id: string; date: string; description: string; amount: number; currency: string; accountLabel: string }[];
  otherCurrencies: { currency: string; total: number }[];
}

export interface SpendingView {
  /** 'legacy': built from the summary endpoint because the period endpoint is missing. */
  mode: 'period' | 'legacy';
  currency: string;
  preset: PeriodPreset;
  /** null in legacy mode (the summary names only the month). */
  period: DateRange | null;
  previous: SpendingPeriod['previous'];
  /** "Spent so far in December". */
  headlineLabel: string;
  spend: number;
  count: number;
  /** null: not known (legacy). */
  refunds: number | null;
  /** null: nothing to compare with. */
  previousSpend: number | null;
  previousIncome: number | null;
  daily: DayTotal[];
  previousDaily: DayTotal[] | null;
  /** Legend names of the two daily series. */
  seriesLabel: string;
  compareLabel: string;
  byCategory: PeriodCategoryTotal[];
  byMerchant: PeriodMerchantTotal[];
  transactions: PeriodTransaction[];
  /** True when `transactions` is not every purchase of the range. */
  transactionsPartial: boolean;
  moneyIn: MoneyInView | null;
  otherCurrencies: { currency: string; spend: number }[];
  /** Amounts with no exchange rate, in this range or the one before it: the two can't be compared. */
  ratesMissing: boolean;
  /** What each category is made of; null when only `transactions` can tell. */
  insideCategory: NonNullable<SpendingPeriod['insideCategory']> | null;
  converted: NonNullable<SpendingPeriod['converted']>;
  customCategories: CustomCategoryLabel[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDay(value: string): boolean {
  return ISO_DAY.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

function toUtc(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function addDays(day: string, days: number): string {
  return new Date(toUtc(day).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** Inclusive day count; 0 when either end is not a date or the range is backwards. */
export function daysBetween(from: string, to: string): number {
  if (!isIsoDay(from) || !isIsoDay(to)) return 0;
  const diff = Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / DAY_MS);
  return diff < 0 ? 0 : diff + 1;
}

/** Today as YYYY-MM-DD on this device. */
export function localToday(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function monthName(day: string, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(toUtc(day));
}

function withYear(day: string, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(
    toUtc(day),
  );
}

/** "Dec 1 – Dec 21, 2026", or "Dec 20, 2025 – Jan 3, 2026" across years. */
export function formatRange(from: string, to: string, locale?: string): string {
  if (!isIsoDay(from) || !isIsoDay(to)) return `${from} – ${to}`;
  if (from === to) return withYear(from, locale);
  if (from.slice(0, 4) !== to.slice(0, 4)) return `${withYear(from, locale)} – ${withYear(to, locale)}`;
  return `${formatShortDate(from, locale)} – ${withYear(to, locale)}`;
}

/** Range without the year, for tight places: "Nov 1 – Nov 21". */
export function formatShortRange(from: string, to: string, locale?: string): string {
  if (from === to) return formatShortDate(from, locale);
  return `${formatShortDate(from, locale)} – ${formatShortDate(to, locale)}`;
}

/** "Today", "Yesterday" or "Sat, Dec 19". */
export function formatDayHeading(day: string, today: string = localToday(), locale?: string): string {
  if (!isIsoDay(day)) return day;
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' as const } : {}),
    timeZone: 'UTC',
  }).format(toUtc(day));
}

export const PRESET_LABELS: Record<Exclude<PeriodPreset, 'custom'>, string> = {
  this_month: 'This month',
  last_month: 'Last month',
  last_30_days: 'Last 30 days',
  last_90_days: 'Last 90 days',
  year_to_date: 'This year',
};

const lastDayOf = (month: string) => {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, number ?? 1, 0)).toISOString().slice(0, 10);
};

/** 'YYYY-MM' when the range is one calendar month, start to end. */
export function wholeMonth(range: Pick<DateRange, 'from' | 'to'>): string | null {
  const month = range.from.slice(0, 7);
  return range.from === `${month}-01` && range.to === lastDayOf(month) ? month : null;
}

/** 'YYYY' when the range is one calendar year, start to end. */
export function wholeYear(range: Pick<DateRange, 'from' | 'to'>): string | null {
  const year = range.from.slice(0, 4);
  return range.from === `${year}-01-01` && range.to === `${year}-12-31` ? year : null;
}

/** Last calendar year. */
export function lastYearSelection(today: string = localToday()): PeriodSelection & { preset: 'custom' } {
  const year = Number(today.slice(0, 4)) - 1;
  return { preset: 'custom', from: `${year}-01-01`, to: `${year}-12-31` };
}

/** The month a selection stands for; null for any other range. */
export function selectedMonth(selection: PeriodSelection, today: string = localToday()): string | null {
  if (selection.preset === 'this_month') return today.slice(0, 7);
  if (selection.preset === 'last_month') return shiftMonth(today.slice(0, 7), -1);
  return selection.preset === 'custom' ? wholeMonth(selection) : null;
}

/** 'YYYY-MM' moved by whole months. */
export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (number ?? 1) - 1 + by, 1)).toISOString().slice(0, 7);
}

/** What to ask the API for to see one month. */
export function monthSelection(month: string, today: string = localToday()): PeriodSelection {
  const current = today.slice(0, 7);
  if (month >= current) return { preset: 'this_month' };
  if (month === shiftMonth(current, -1)) return { preset: 'last_month' };
  return { preset: 'custom', from: `${month}-01`, to: lastDayOf(month) };
}

/** "December 2026" */
export function monthTitle(month: string, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(toUtc(`${month}-01`));
}

/** What the period control says: the month, or the name or dates of another range. */
export function selectionTitle(selection: PeriodSelection, today: string = localToday()): string {
  const month = selectedMonth(selection, today);
  if (month) return monthTitle(month);
  return selection.preset === 'custom' ? (wholeYear(selection) ?? formatRange(selection.from, selection.to)) : PRESET_LABELS[selection.preset as keyof typeof PRESET_LABELS];
}

function headlineLabel(preset: PeriodPreset, period: DateRange): string {
  switch (preset) {
    case 'this_month':
      return `Spent so far in ${monthName(period.from)}`;
    case 'last_month':
      return `Spent in ${monthName(period.from)}`;
    case 'last_30_days':
      return 'Spent in the last 30 days';
    case 'last_90_days':
      return 'Spent in the last 90 days';
    case 'year_to_date':
      return `Spent so far in ${period.from.slice(0, 4)}`;
    default: {
      const month = wholeMonth(period);
      return month || wholeYear(period) ? `Spent in ${month ? monthTitle(month) : wholeYear(period)}` : `Spent, ${formatRange(period.from, period.to)}`;
    }
  }
}

function seriesLabel(preset: PeriodPreset, period: DateRange): string {
  if (preset === 'this_month' || preset === 'last_month' || wholeMonth(period)) return monthName(period.from);
  if (preset === 'year_to_date' || wholeYear(period)) return period.from.slice(0, 4);
  return formatShortRange(period.from, period.to);
}

function compareLabel(preset: PeriodPreset, previous: DateRange | null): string {
  if (!previous) return 'Previous period';
  if (preset === 'this_month' || preset === 'last_month' || wholeMonth(previous)) return monthName(previous.from);
  if (preset === 'year_to_date' || wholeYear(previous)) return previous.from.slice(0, 4);
  return formatShortRange(previous.from, previous.to);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function viewFromPeriod(data: SpendingPeriod): SpendingView {
  const hasPrevious = data.previous != null && data.previous.coverage !== 'none' && data.previousTotals != null;
  const moneyInOther = data.otherCurrencies
    .filter((o) => o.moneyIn > 0)
    .map((o) => ({ currency: o.currency, total: o.moneyIn }));

  return {
    mode: 'period',
    currency: data.currency,
    preset: data.preset,
    period: data.period,
    previous: data.previous,
    headlineLabel: headlineLabel(data.preset, data.period),
    spend: data.totals.spend,
    count: data.totals.count,
    refunds: data.totals.refunds,
    previousSpend: hasPrevious ? (data.previousTotals?.spend ?? null) : null,
    previousIncome: hasPrevious ? (data.previousTotals?.moneyIn ?? null) : null,
    daily: data.daily,
    previousDaily: hasPrevious ? data.previousDaily : null,
    seriesLabel: seriesLabel(data.preset, data.period),
    compareLabel: compareLabel(data.preset, data.previous),
    byCategory: data.byCategory,
    byMerchant: data.byMerchant,
    transactions: data.transactions,
    transactionsPartial: data.transactionsTruncated,
    moneyIn:
      data.totals.moneyInCount > 0 || data.moneyIn.length > 0 || moneyInOther.length > 0
        ? {
            total: data.totals.moneyIn,
            count: data.totals.moneyInCount,
            rows: data.moneyIn.map((r) => ({ ...r, currency: data.currency })),
            otherCurrencies: moneyInOther,
          }
        : null,
    otherCurrencies: data.otherCurrencies.filter((o) => o.spend !== 0).map((o) => ({ currency: o.currency, spend: o.spend })),
    ratesMissing: data.otherCurrencies.some((o) => o.spend !== 0 || o.moneyIn !== 0 || (o.previousSpend ?? 0) !== 0 || (o.previousMoneyIn ?? 0) !== 0),
    insideCategory: data.insideCategory ?? null,
    converted: data.converted ?? [],
    customCategories: data.customCategories ?? [],
  };
}

/** The older summary endpoint drawn in the new layout: this month, no per-category comparison. */
export function viewFromSummary(summary: SpendingSummary): SpendingView {
  const moneyIn = summary.moneyIn;
  // PR-safe read: newer summaries carry the user's own category labels.
  const custom = (summary as { customCategories?: CustomCategoryLabel[] }).customCategories ?? [];
  return {
    mode: 'legacy',
    currency: summary.currency,
    preset: 'this_month',
    period: null,
    previous: null,
    headlineLabel: monthSoFarLabel(summary.month.label),
    spend: summary.month.total,
    count: summary.month.count,
    refunds: null,
    previousSpend: summary.month.previousMonthToDateTotal,
    previousIncome: null,
    daily: summary.daily,
    previousDaily: null,
    seriesLabel: 'Last 30 days',
    compareLabel: 'Previous period',
    byCategory: summary.byCategory.map((c) => ({ ...c, previousTotal: null })),
    byMerchant: [],
    transactions: summary.recent.map((tx) => ({
      ...tx,
      merchantKey: tx.merchant.trim().toUpperCase(),
      cardId: tx.cardLabel,
    })),
    transactionsPartial: true,
    moneyIn:
      moneyIn && (moneyIn.month.count > 0 || moneyIn.recent.length > 0)
        ? {
            total: moneyIn.month.total,
            count: moneyIn.month.count,
            rows: moneyIn.recent,
            otherCurrencies: moneyIn.otherCurrencies.map((o) => ({ currency: o.currency, total: o.monthTotal })),
          }
        : null,
    otherCurrencies: summary.otherCurrencies.map((o) => ({ currency: o.currency, spend: o.monthTotal })),
    ratesMissing: false,
    insideCategory: null,
    converted: [],
    customCategories: custom,
  };
}

/** "car_parking" / "c_car_parking" -> "Car parking". */
function humanizeKey(key: string): string {
  const words = key
    .replace(/^c_/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (!words) return CATEGORY_META.other.label;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Label for any category key: built-in, one of the user's own, or a key this
 * build has never seen (shown in plain words rather than as "Other").
 */
export function displayCategoryLabel(key: string | null | undefined, custom: readonly CustomCategoryLabel[] = []): string {
  if (!key) return CATEGORY_META.other.label;
  if (isSpendingCategory(key)) return CATEGORY_META[key].label;
  const own = custom.find((c) => c.key === key);
  return own ? own.label : humanizeKey(key);
}

export type ChartUnit = 'day' | 'week' | 'month';

export interface ChartBucket {
  key: string;
  label: string;
  title: string;
  value: number;
  compare: number | null;
}

/** Days up to about six weeks read fine as days; longer ranges start as weeks or months. */
export function defaultChartUnit(dayCount: number): ChartUnit {
  if (dayCount <= 45) return 'day';
  if (dayCount <= 190) return 'week';
  return 'month';
}

/**
 * Daily totals grouped into bars. The comparison series lines up by position
 * (first day against first day), as the API defines it.
 */
export function bucketDaily(
  daily: readonly DayTotal[],
  previousDaily: readonly DayTotal[] | null,
  unit: ChartUnit,
  locale?: string,
): ChartBucket[] {
  const groups: { start: number; end: number }[] = [];
  if (unit === 'day') {
    daily.forEach((_, i) => groups.push({ start: i, end: i }));
  } else if (unit === 'week') {
    for (let i = 0; i < daily.length; i += 7) groups.push({ start: i, end: Math.min(i + 6, daily.length - 1) });
  } else {
    daily.forEach((day, i) => {
      const last = groups[groups.length - 1];
      const lastDay = last ? daily[last.start] : undefined;
      if (last && lastDay && lastDay.date.slice(0, 7) === day.date.slice(0, 7)) last.end = i;
      else groups.push({ start: i, end: i });
    });
  }

  return groups.map(({ start, end }) => {
    const first = daily[start] as DayTotal;
    const last = daily[end] as DayTotal;
    let value = 0;
    let compare: number | null = null;
    for (let i = start; i <= end; i += 1) {
      value += daily[i]?.total ?? 0;
      const prev = previousDaily?.[i];
      if (prev) compare = (compare ?? 0) + prev.total;
    }
    const label =
      unit === 'month'
        ? new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(toUtc(first.date))
        : unit === 'week'
          ? formatShortDate(first.date, locale)
          : String(Number(first.date.slice(8, 10)));
    const title = start === end ? withYear(first.date, locale) : formatRange(first.date, last.date, locale);
    return { key: first.date, label, title, value: round2(value), compare: compare === null ? null : round2(compare) };
  });
}

/**
 * Purchases per bar of `bucketDaily(daily, ..., unit)`, counted from the
 * purchase list the same way the page counts them everywhere (a refund is a
 * row too). Only right when `transactions` holds every purchase of the range.
 */
export function bucketPurchaseCounts(
  daily: readonly DayTotal[],
  transactions: readonly PeriodTransaction[],
  unit: ChartUnit,
  category: string | null = null,
): number[] {
  const perDay = new Map<string, number>();
  for (const tx of transactions) {
    if (category !== null && tx.category !== category) continue;
    perDay.set(tx.date, (perDay.get(tx.date) ?? 0) + 1);
  }
  const counts: number[] = [];
  daily.forEach((day, i) => {
    const previous = daily[i - 1];
    const startsBucket =
      i === 0 ||
      unit === 'day' ||
      (unit === 'week' ? i % 7 === 0 : previous !== undefined && previous.date.slice(0, 7) !== day.date.slice(0, 7));
    if (startsBucket) counts.push(0);
    counts[counts.length - 1] = (counts[counts.length - 1] ?? 0) + (perDay.get(day.date) ?? 0);
  });
  return counts;
}

/** One category's spend per day of `daily`, from the purchases. */
export function categoryDaily(
  daily: readonly DayTotal[],
  transactions: readonly PeriodTransaction[],
  category: string,
): DayTotal[] {
  const totals = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.category !== category) continue;
    totals.set(tx.date, (totals.get(tx.date) ?? 0) + tx.amount);
  }
  return daily.map((day) => ({ date: day.date, total: round2(totals.get(day.date) ?? 0) }));
}

/** Default range of the page. */
export const DEFAULT_SELECTION: PeriodSelection = { preset: 'this_month' };

export function isDefaultSelection(selection: PeriodSelection): boolean {
  return selection.preset === 'this_month';
}
