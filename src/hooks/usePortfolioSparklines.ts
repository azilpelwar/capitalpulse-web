import { useEffect, useMemo, useState } from 'react';
import { portfolioService } from '@/services/portfolio';
import type { SparklinesResponse } from '@/types/portfolio';

/**
 * The one-year price line of every security the user holds, from ONE request
 * (`GET /portfolio/sparklines`) shared by every row and card on the page.
 *
 * - One request per page: components that call the hook at the same time
 *   share one in-flight request, and the answer is kept for a few minutes so
 *   moving between Overview and Holdings does not ask again.
 * - Series are keyed by `priceKey`, so the same security in several accounts
 *   shares one series.
 * - If the endpoint is not there (an older server answers 404) or fails,
 *   `available` is false and the pages simply leave the lines out.
 */

export const SPARKLINE_DAYS = 365;
/** The longest window a server from before the one-year lines answers. */
const LEGACY_MAX_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

/** A window in words: "1 year", "2 years", "6 months", "30 days". */
export function periodLabel(days: number): string {
  if (days >= 360) {
    const years = Math.round(days / 365.25);
    return years === 1 ? '1 year' : `${years} years`;
  }
  if (days >= 60) return `${Math.round(days / 30.4)} months`;
  return `${Math.max(1, Math.round(days))} days`;
}

/**
 * The window a series really covers. A security whose stored history starts
 * inside the window (newly listed, newly priced, a fund recorded since last
 * month) is described by its own span, never by the window asked for.
 */
export function coveredDays(firstDate: string | undefined, windowDays: number, now: number = Date.now()): number {
  const start = firstDate ? Date.parse(`${firstDate.slice(0, 10)}T00:00:00Z`) : NaN;
  if (!Number.isFinite(start)) return windowDays;
  const span = Math.round((now - start) / DAY_MS);
  // Weekends, holidays and weekly points leave a gap at the start of a full window.
  return span >= windowDays - 14 || span <= 0 ? windowDays : span;
}
const FRESH_MS = 5 * 60 * 1000;
/** A failure is remembered briefly so a page full of rows does not retry in a loop. */
const FAILED_MS = 60 * 1000;

/** Why a holding has no line, in the words shown to the user. */
export const NO_LINE_REASON = {
  no_history: 'No daily price history for this holding',
  no_prices: 'Prices not available yet',
} as const;
export type NoLineReason = keyof typeof NO_LINE_REASON;

export type HoldingSparkline =
  | { status: 'ready'; closes: number[]; currency: string; days: number; /** The span the closes cover, in words. */ period: string; /** Dates of the first and last close (YYYY-MM-DD). */ from?: string; to?: string; /** The date of each close (YYYY-MM-DD), in step with `closes`. */ dates?: string[]; /** First stored close, when history starts inside the window. */ since?: string }
  | { status: 'none'; reason: NoLineReason }
  | { status: 'loading' };

export interface PortfolioSparklines {
  /** False when the lines cannot be had at all (endpoint missing or failed): leave their column out. */
  available: boolean;
  loading: boolean;
  days: number;
  /** The line of one holding, by its `priceKey`. Null or missing key: no price history. */
  of: (priceKey: string | null | undefined) => HoldingSparkline;
}

interface CacheEntry {
  at: number;
  promise: Promise<SparklinesResponse | null>;
  /** Undefined while in flight; null when the request failed. */
  result?: SparklinesResponse | null;
}

const cache = new Map<number, CacheEntry>();

function isResponse(value: unknown): value is SparklinesResponse {
  return typeof value === 'object' && value !== null && typeof (value as SparklinesResponse).series === 'object' && (value as SparklinesResponse).series !== null;
}

function load(days: number): CacheEntry {
  const existing = cache.get(days);
  if (existing) {
    const age = Date.now() - existing.at;
    const pending = existing.result === undefined;
    if (pending || age < (existing.result === null ? FAILED_MS : FRESH_MS)) return existing;
  }
  const entry: CacheEntry = {
    at: Date.now(),
    // Started inside a promise so that anything going wrong, even synchronously, ends as "no lines".
    promise: Promise.resolve()
      .then(() => portfolioService.getSparklines(days))
      // A server from before the one-year lines refuses a long window: ask for the longest it has.
      .catch((error: unknown) => {
        const refused = (error as { status?: number } | null)?.status === 400;
        if (!refused || days <= LEGACY_MAX_DAYS) throw error;
        return portfolioService.getSparklines(LEGACY_MAX_DAYS);
      })
      .then((response) => (isResponse(response) ? response : null))
      // A 404 from a server that does not have the endpoint yet lands here: no lines, no error shown.
      .catch(() => null),
  };
  void entry.promise.then((result) => {
    entry.result = result;
    entry.at = Date.now();
  });
  cache.set(days, entry);
  return entry;
}

/** Forget what was fetched (tests, sign-out). */
export function resetSparklinesCache(): void {
  cache.clear();
}

/** The line of one holding out of a response. Pure. */
export function sparklineOf(
  response: SparklinesResponse | null | undefined,
  priceKey: string | null | undefined,
  now: number = Date.now(),
): HoldingSparkline {
  if (!priceKey) return { status: 'none', reason: 'no_history' };
  if (!response) return { status: 'loading' };
  const series = response.series[priceKey];
  const points = (series?.points ?? []).filter((point) => Number.isFinite(Number(point?.close)));
  const closes = points.map((point) => Number(point.close));
  // One close is a dot, not a line.
  if (series && closes.length >= 2) {
    const windowDays = response.days || SPARKLINE_DAYS;
    const covered = coveredDays(points[0]?.date, windowDays, now);
    return {
      status: 'ready',
      closes,
      currency: series.currency,
      days: windowDays,
      period: periodLabel(covered),
      from: String(points[0]?.date ?? '').slice(0, 10),
      to: String(points[points.length - 1]?.date ?? '').slice(0, 10),
      dates: points.map((point) => String(point?.date ?? '').slice(0, 10)),
      ...(covered < windowDays && points[0]?.date ? { since: points[0].date.slice(0, 10) } : {}),
    };
  }
  // In `unavailable`, in `series` with too few closes, or in neither: nothing to draw yet.
  return { status: 'none', reason: 'no_prices' };
}

/**
 * @param enabled pass false while there is nothing to draw lines for (no holdings yet): no request is made.
 */
export function usePortfolioSparklines(enabled = true, days: number = SPARKLINE_DAYS): PortfolioSparklines {
  const [state, setState] = useState<{ days: number; result: SparklinesResponse | null } | null>(null);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    const entry = load(days);
    void entry.promise.then((result) => {
      if (!cancelled) setState({ days, result });
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, days]);

  return useMemo(() => {
    const settled = enabled && state !== null && state.days === days;
    const result = settled ? state.result : undefined;
    return {
      available: enabled && result !== null,
      loading: enabled && !settled,
      days: result?.days || days,
      of: (priceKey) => sparklineOf(result, priceKey),
    };
  }, [enabled, state, days]);
}
