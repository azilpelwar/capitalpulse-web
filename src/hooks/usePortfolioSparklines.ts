import { useEffect, useMemo, useState } from 'react';
import { portfolioService } from '@/services/portfolio';
import type { SparklinesResponse } from '@/types/portfolio';

/**
 * The 30-day price line of every security the user holds, from ONE request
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

export const SPARKLINE_DAYS = 30;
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
  | { status: 'ready'; closes: number[]; currency: string; days: number }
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
): HoldingSparkline {
  if (!priceKey) return { status: 'none', reason: 'no_history' };
  if (!response) return { status: 'loading' };
  const series = response.series[priceKey];
  const closes = (series?.points ?? [])
    .map((point) => Number(point?.close))
    .filter((close) => Number.isFinite(close));
  // One close is a dot, not a line.
  if (series && closes.length >= 2) {
    return { status: 'ready', closes, currency: series.currency, days: response.days || SPARKLINE_DAYS };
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
