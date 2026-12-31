import { useCallback, useEffect, useRef, useState } from 'react';
import { browserTimeZone } from '@/features/spending/format';
import type { PeriodSelection, DateRange, RecurringResponse, SpendingMonthly, SpendingPeriod, SpendingReview } from '@/features/spending/periodContract';
import { isAbortError } from '@/lib/api/errors';
import { isEndpointMissing, spendingPeriodService } from '@/services/spendingPeriod';

/** No account left out (one value, so the hooks don't ask again on every render). */
const NONE: readonly string[] = [];

export interface SpendingPeriodState {
  /** Last good answer; kept while another range loads. */
  data: SpendingPeriod | null;
  /** `data` is for other dates or accounts than the ones asked for. */
  stale: boolean;
  loading: boolean;
  /** Friendly message of the last failure (not a 404). */
  error: string | null;
  /** The endpoint answered 404: this backend does not have it. The page falls back to the summary. */
  missing: boolean;
  refetch: () => Promise<void>;
}

/** `GET /spending/period` for the chosen range, in the browser's time zone. */
export function useSpendingPeriod(selection: PeriodSelection, exclude: readonly string[] = NONE): SpendingPeriodState {
  const [answer, setAnswer] = useState<{ key: string; data: SpendingPeriod } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const preset = selection.preset;
  const from = selection.preset === 'custom' ? selection.from : '';
  const to = selection.preset === 'custom' ? selection.to : '';

  const key = [preset, from, to, ...exclude].join('|');

  const refetch = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    try {
      const wanted: PeriodSelection = preset === 'custom' ? { preset, from, to } : { preset };
      const next = await spendingPeriodService.getSpendingPeriod(wanted, browserTimeZone(), controller.signal, exclude);
      if (controller.signal.aborted) return;
      setAnswer({ key, data: next });
      setError(null);
      setMissing(false);
    } catch (err: unknown) {
      if (isAbortError(err) || controller.signal.aborted) return;
      if (isEndpointMissing(err)) {
        setMissing(true);
        setError(null);
      } else {
        setError("Couldn't load this period. Try again in a moment.");
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [preset, from, to, exclude, key]);

  useEffect(() => {
    // Yield once so no setState runs synchronously in the effect body (same as useSpendingSummary).
    void (async () => {
      await Promise.resolve();
      await refetch();
    })();
    return () => controllerRef.current?.abort();
  }, [refetch]);

  return { data: answer?.data ?? null, stale: answer !== null && answer.key !== key, loading, error, missing, refetch };
}

type Dates = Pick<DateRange, 'from' | 'to'>;

/**
 * `GET /spending/review` for the range on screen. `data` is null while it
 * loads and when it fails or is not deployed: the page then shows its figures
 * without the parts that need it. `version` goes up when something was saved.
 */
export function useSpendingReview(
  range: Dates | null,
  compare: Dates | null,
  exclude: readonly string[] = NONE,
  version = 0,
): { data: SpendingReview | null; loading: boolean } {
  const [answer, setAnswer] = useState<{ key: string; data: SpendingReview | null } | null>(null);
  const [from, to] = [range?.from ?? '', range?.to ?? ''];
  const [before, beforeTo] = [compare?.from ?? '', compare?.to ?? ''];
  const key = [from, to, before, beforeTo, ...exclude].join('|');
  useEffect(() => {
    if (!from) return undefined;
    const controller = new AbortController();
    void (async () => {
      let data: SpendingReview | null = null;
      try {
        data = await spendingPeriodService.getSpendingReview(
          { from, to },
          before ? { from: before, to: beforeTo } : null,
          controller.signal,
          exclude,
        );
      } catch {
        // Older backend or a failure: the page does without.
      }
      if (!controller.signal.aborted) setAnswer({ key, data });
    })();
    return () => controller.abort();
  }, [key, from, to, before, beforeTo, exclude, version]);
  const current = answer?.key === key;
  return { data: current ? answer.data : null, loading: from !== '' && !current };
}

export interface RecurringState {
  data: RecurringResponse | null;
  loading: boolean;
  error: string | null;
  /** 404: not deployed. The recurring and insight sections hide. */
  missing: boolean;
  refetch: () => Promise<void>;
  /** Replace the data in place (optimistic cancel-plan updates). */
  update: (change: (current: RecurringResponse) => RecurringResponse) => void;
}

/** `GET /spending/recurring`: recurring series, what is due soon, insight flags, savings. */
export function useRecurring(exclude: readonly string[] = NONE): RecurringState {
  const [data, setData] = useState<RecurringResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  const refetch = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    try {
      const next = await spendingPeriodService.getRecurring(browserTimeZone(), controller.signal, exclude);
      if (controller.signal.aborted) return;
      setData(next);
      setError(null);
      setMissing(false);
    } catch (err: unknown) {
      if (isAbortError(err) || controller.signal.aborted) return;
      if (isEndpointMissing(err)) setMissing(true);
      else setError("Couldn't load recurring charges.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [exclude]);

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      await refetch();
    })();
    return () => controllerRef.current?.abort();
  }, [refetch]);

  const update = useCallback((change: (current: RecurringResponse) => RecurringResponse) => {
    setData((current) => (current ? change(current) : current));
  }, []);

  return { data, loading, error, missing, refetch, update };
}

/**
 * `GET /spending/monthly`. Null while loading, and when the endpoint is not
 * there or fails: the month-by-month parts are then simply left out.
 */
export function useSpendingMonthly(exclude: readonly string[] = NONE): { data: SpendingMonthly | null; refetch: () => Promise<void> } {
  const [data, setData] = useState<SpendingMonthly | null>(null);
  const refetch = useCallback(async (signal?: AbortSignal) => {
    try {
      const next = await spendingPeriodService.getSpendingMonthly(browserTimeZone(), 12, signal, exclude);
      if (!signal?.aborted) setData(next);
    } catch {
      // Keep what is on screen.
    }
  }, [exclude]);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      await Promise.resolve();
      await refetch(controller.signal);
    })();
    return () => controller.abort();
  }, [refetch]);
  return { data, refetch: () => refetch() };
}
