import type {
  ChartPayload,
  SeriesPoint,
  ValueFormat,
} from '@/features/chat/contract';
import type { NetWorthPoint } from '@/types/analytics';
import { maskAmount } from '@/design/amountVisibility';
import { fixAcronymCasing } from '@/utils/labels';

export type FormatChartValueOpts = {
  currency: string;
  valueFormat?: ValueFormat | string;
  kind?: string;
};

export type ChartDelta = {
  sign: '+' | '−' | '';
  abs: string;
  pct: string;
  direction: 'up' | 'down' | 'flat';
  delta: number;
  pctValue: number;
  /**
   * Percent-of-start in parentheses. Hidden when the series is already a
   * percent, and when that percent rounds to 0.00.
   */
  showPercentOfStart: boolean;
};

/** Page 2 footnote for net_worth_vs_benchmark. Shown even if the server omits it. */
export const BENCHMARK_FOOTNOTE =
  'Net worth change includes deposits and withdrawals; not a like-for-like return.';

export function footnotesForChart(chart: ChartPayload): string[] {
  const notes = chart.footnotes ?? [];
  if (chart.kind !== 'net_worth_vs_benchmark') {
    return notes;
  }
  if (notes.includes(BENCHMARK_FOOTNOTE)) {
    return notes;
  }
  return [...notes, BENCHMARK_FOOTNOTE];
}

function displayedMagnitudeIsZero(formatted: string): boolean {
  const digits = formatted.replace(/\D/g, '');
  return digits.length > 0 && /^0+$/.test(digits);
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function resolveValueFormat(
  valueFormat: ValueFormat | string | undefined,
  kind: string | undefined,
): 'currency' | 'percent' | 'number' {
  if (kind === 'fx_rate') {
    return 'number';
  }
  if (valueFormat === 'percent') {
    return 'percent';
  }
  // Unknown valueFormat → currency (D / §1a.4)
  return 'currency';
}

function formatCurrencyAmount(value: number, currency: string): string {
  const known = currency === 'USD' || currency === 'CAD' || currency === 'INR';
  if (!known) {
    const locale = 'en-US';
    const formatted = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
    return `${formatted} ${currency}`;
  }

  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  try {
    let formatted = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
    if (currency === 'CAD') {
      formatted = formatted.replace(/^CA\$/, 'C$').replace(/CA\$/, 'C$');
    }
    return formatted;
  } catch {
    return value.toFixed(2);
  }
}

export function formatChartValue(
  value: number,
  opts: FormatChartValueOpts,
): string {
  if (!Number.isFinite(value)) {
    return '';
  }
  const format = resolveValueFormat(opts.valueFormat, opts.kind);
  if (format === 'percent') {
    return `${value.toFixed(2)}%`;
  }
  if (format === 'number') {
    return value.toFixed(4);
  }
  return maskAmount(formatCurrencyAmount(value, opts.currency));
}

export function formatChartDelta(
  first: number,
  last: number,
  opts: FormatChartValueOpts,
): ChartDelta {
  const format = resolveValueFormat(opts.valueFormat, opts.kind);
  const delta = last - first;
  const pctValue = first === 0 ? 0 : (delta / Math.abs(first)) * 100;
  const abs = formatChartValue(Math.abs(delta), opts);
  const pctRounded = Math.abs(pctValue).toFixed(2);
  const pct = `${pctRounded}%`;
  const pctRoundsToZero = pctRounded === '0.00';
  const absRoundsToZero = displayedMagnitudeIsZero(abs);
  const showPercentOfStart = format !== 'percent' && !pctRoundsToZero;

  let direction: ChartDelta['direction'] =
    delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  let sign: ChartDelta['sign'] = delta > 0 ? '+' : delta < 0 ? '−' : '';

  // A move that displays as 0 (and has no meaningful percent) is flat, so the
  // badge does not read "(+0.00%)".
  if (absRoundsToZero && (format === 'percent' || pctRoundsToZero)) {
    direction = 'flat';
    sign = '';
  }

  return {
    sign,
    abs,
    pct,
    direction,
    delta,
    pctValue,
    showPercentOfStart,
  };
}

/**
 * D1: first key that exists in chart.series among:
 * displayCurrency → defaultCurrency → 'CAD' → first key.
 */
export function pickInitialCurrency(
  chart: ChartPayload,
  displayCurrency: string,
): string {
  const series = chart.series ?? {};
  const keys = Object.keys(series);
  const candidates = [displayCurrency, chart.defaultCurrency, 'CAD'];
  for (const candidate of candidates) {
    if (candidate && Object.prototype.hasOwnProperty.call(series, candidate)) {
      return candidate;
    }
  }
  return keys[0] ?? displayCurrency ?? 'CAD';
}

/** Valid ISO dates only; duplicate dates keep last; sorted ascending; finite y. */
export function toLinePoints(points: SeriesPoint[] | undefined): NetWorthPoint[] {
  if (!points?.length) {
    return [];
  }

  const byDate = new Map<string, number>();
  for (const point of points) {
    if (!ISO_DATE_RE.test(point.x)) {
      continue;
    }
    if (!Number.isFinite(point.y)) {
      continue;
    }
    byDate.set(point.x, point.y);
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([time, value]) => ({ time, value }));
}

/**
 * Benchmark % points (`b`) for net_worth_vs_benchmark.
 * Only includes points where `b` is finite; duplicate dates keep last; sorted.
 */
export function toBenchmarkPoints(
  points: SeriesPoint[] | undefined,
): NetWorthPoint[] {
  if (!points?.length) {
    return [];
  }

  const byDate = new Map<string, number>();
  for (const point of points) {
    if (!ISO_DATE_RE.test(point.x)) {
      continue;
    }
    if (!Number.isFinite(point.b)) {
      continue;
    }
    byDate.set(point.x, point.b as number);
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([time, value]) => ({ time, value }));
}

/**
 * D2: render as received; only if more than 8 slices, top 7 by value + Other.
 */
export function groupPieSlices(
  points: SeriesPoint[] | undefined,
): Array<{ name: string; value: number }> {
  const rows = (points ?? [])
    .filter((p) => Number.isFinite(p.y) && p.y > 0)
    .map((p) => ({ name: fixAcronymCasing(p.x), value: p.y }));

  if (rows.length <= 8) {
    return rows;
  }

  const sorted = [...rows].sort((a, b) => b.value - a.value);
  const top = sorted.slice(0, 7);
  const rest = sorted.slice(7);
  const otherSum = rest.reduce((sum, row) => sum + row.value, 0);
  return [...top, { name: 'Other', value: otherSum }];
}

function seriesFor(
  chart: ChartPayload,
  currency: string,
): SeriesPoint[] {
  return chart.series?.[currency] ?? [];
}

export function chartSummary(chart: ChartPayload, currency: string): string {
  const footnotes = footnotesForChart(chart);
  const points = seriesFor(chart, currency);
  const formatOpts: FormatChartValueOpts = {
    currency,
    valueFormat: chart.valueFormat,
    kind: chart.kind,
  };
  const series = chart.series ?? {};

  if (!points.length || Object.keys(series).length === 0) {
    const note = footnotes.length ? ` ${footnotes.join(' ')}` : '';
    return `${chart.title}: no data.${note}`.trim();
  }

  const asOfSuffix =
    typeof chart.asOf === 'string' && chart.asOf.trim().length > 0
      ? ` As of ${chart.asOf}.`
      : '';

  if (chart.type === 'pie') {
    const slices = groupPieSlices(points);
    const total = slices.reduce((s, r) => s + r.value, 0) || 1;
    const parts = slices
      .map((s) => `${s.name} ${((s.value / total) * 100).toFixed(0)}%`)
      .join(', ');
    return `${chart.title}: ${parts}.${asOfSuffix}`.trim();
  }

  if (chart.type === 'bar') {
    const months = isMonthSeries(points);
    const parts = points
      .filter((p) => Number.isFinite(p.y))
      .map((p) => {
        const name = months ? monthLabels(p.x).long : p.x;
        const before = comparisonNote(p, formatOpts);
        return `${name} ${formatChartValue(p.y, formatOpts)}${before ? ` (${before.toLowerCase()})` : ''}`;
      })
      .join(', ');
    return `${chart.title}: ${parts}.${asOfSuffix}`.trim();
  }

  // line (and unknown type treated as line summary when we have points)
  const line = toLinePoints(points);
  if (!line.length) {
    const note = footnotes.length ? ` ${footnotes.join(' ')}` : '';
    return `${chart.title}: no data.${note}`.trim();
  }

  const first = line[0]!;
  const last = line[line.length - 1]!;
  const delta = formatChartDelta(first.value, last.value, formatOpts);
  const directionWord =
    delta.direction === 'up'
      ? 'up'
      : delta.direction === 'down'
        ? 'down'
        : 'unchanged';
  const rangePart = chart.range ? `${chart.range}, ` : '';
  const firstFmt = formatChartValue(first.value, formatOpts);
  const lastFmt = formatChartValue(last.value, formatOpts);
  const percentSuffix = delta.showPercentOfStart
    ? ` (${delta.sign === '−' ? '−' : '+'}${delta.pct})`
    : '';
  const deltaPart =
    delta.direction === 'flat'
      ? 'unchanged'
      : `${directionWord} ${delta.sign}${delta.abs}${percentSuffix}`;

  // fx_rate: prefer BASE/QUOTE from params.symbol in the summary unit slot.
  const unitLabel =
    chart.kind === 'fx_rate' && chart.params.symbol
      ? chart.params.symbol
      : currency;

  return `${chart.title}, ${rangePart}${unitLabel}: from ${firstFmt} on ${first.time} to ${lastFmt} on ${last.time}, ${deltaPart}.${asOfSuffix}`.trim();
}

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** True when every x is a month ('YYYY-MM'): the bars are a timeline, not a ranking. */
export function isMonthSeries(points: SeriesPoint[] | undefined): boolean {
  return !!points && points.length > 0 && points.every((p) => MONTH_RE.test(p.x));
}

/** 'YYYY-MM' as a short axis label ("Dec") and a full name ("December 2026"). */
export function monthLabels(month: string): { short: string; long: string } {
  const match = MONTH_RE.exec(month);
  if (!match) {
    return { short: month, long: month };
  }
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return {
    short: date.toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' }),
    long: date.toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
  };
}

/** Bars that are amounts (how much), not signed changes (up or down). */
export function isAmountBarKind(kind: string): boolean {
  return kind === 'holdings_bar' || kind.startsWith('spending_');
}

/**
 * The line under a bar's amount when the chart carries the earlier period's
 * amount for it (`b`): what it was before, or that it is new.
 */
export function comparisonNote(point: SeriesPoint, opts: FormatChartValueOpts): string | null {
  if (typeof point.b !== 'number' || !Number.isFinite(point.b)) {
    return null;
  }
  if (point.b === 0) {
    return point.y > 0 ? 'Nothing before' : null;
  }
  return `${formatChartValue(point.b, opts)} before`;
}

export function seriesKeys(chart: ChartPayload): string[] {
  return Object.keys(chart.series ?? {});
}

export function isSeriesEmpty(chart: ChartPayload, currency: string): boolean {
  const keys = seriesKeys(chart);
  if (keys.length === 0) {
    return true;
  }
  const points = chart.series?.[currency];
  return !points || points.length === 0;
}

export function resolveTimeSeriesValueFormat(
  chart: ChartPayload,
): 'currency' | 'percent' | 'number' {
  return resolveValueFormat(chart.valueFormat, chart.kind);
}
