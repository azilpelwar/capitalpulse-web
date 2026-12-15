import { useCallback, useEffect, useRef, useState } from 'react';
import type { SpendingSummary } from '@/features/spending/contract';
import { browserTimeZone } from '@/features/spending/format';
import { spendingService } from '@/services/spending';
import { isAbortError } from '@/lib/api/errors';

export interface SpendingSummaryState {
  summary: SpendingSummary | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/** Signed-in spending summary for the browser's time zone. Keeps the last good data on error. */
export function useSpendingSummary(): SpendingSummaryState {
  const [summary, setSummary] = useState<SpendingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const refetch = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    try {
      const data = await spendingService.getSpendingSummary(browserTimeZone(), controller.signal);
      if (controller.signal.aborted) return;
      setSummary(data);
      setError(null);
    } catch (err: unknown) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setError("Couldn't load your spending. Try again in a moment.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Yield once so no setState runs synchronously in the effect body (same as useBankData).
    void (async () => {
      await Promise.resolve();
      await refetch();
    })();
    return () => controllerRef.current?.abort();
  }, [refetch]);

  return { summary, loading, error, refetch };
}
