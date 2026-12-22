import { useCallback, useEffect, useRef, useState } from 'react';
import { browserTimeZone } from '@/features/spending/format';
import type { PeriodSelection, RecurringResponse, SpendingMonthly, SpendingPeriod } from '@/features/spending/periodContract';
import { isAbortError } from '@/lib/api/errors';
import { isEndpointMissing, spendingPeriodService } from '@/services/spendingPeriod';

export interface SpendingPeriodState {
  /** Last good answer; kept while another range loads. */
  data: SpendingPeriod | null;
  loading: boolean;
  /** Friendly message of the last failure (not a 404). */
  error: string | null;
  /** The endpoint answered 404: this backend does not have it. The page falls back to the summary. */
  missing: boolean;
  refetch: () => Promise<void>;
}

/** `GET /spending/period` for the chosen range, in the browser's time zone. */
export function useSpendingPeriod(selection: PeriodSelection): SpendingPeriodState {
  const [data, setData] = useState<SpendingPeriod | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const preset = selection.preset;
  const from = selection.preset === 'custom' ? selection.from : '';
  const to = selection.preset === 'custom' ? selection.to : '';

  const refetch = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    try {
      const wanted: PeriodSelection = preset === 'custom' ? { preset, from, to } : { preset };
      const next = await spendingPeriodService.getSpendingPeriod(wanted, browserTimeZone(), controller.signal);
      if (controller.signal.aborted) return;
      setData(next);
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
  }, [preset, from, to]);

  useEffect(() => {
    // Yield once so no setState runs synchronously in the effect body (same as useSpendingSummary).
    void (async () => {
      await Promise.resolve();
      await refetch();
    })();
    return () => controllerRef.current?.abort();
  }, [refetch]);

  return { data, loading, error, missing, refetch };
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
export function useRecurring(): RecurringState {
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
      const next = await spendingPeriodService.getRecurring(browserTimeZone(), controller.signal);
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
  }, []);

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
 * `GET /spending/monthly`, asked for once and only when something needs it
 * (a category is opened). Null while loading, and when the endpoint is not
 * there or fails: the month-by-month part is then simply left out.
 */
export function useSpendingMonthly(enabled: boolean): SpendingMonthly | null {
  const [data, setData] = useState<SpendingMonthly | null>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (!enabled || asked.current) return;
    asked.current = true;
    const controller = new AbortController();
    spendingPeriodService
      .getSpendingMonthly(browserTimeZone(), 12, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setData(next);
      })
      .catch(() => undefined);
    // Not aborted on cleanup: the answer is kept for the next time a category is opened.
  }, [enabled]);
  return data;
}
