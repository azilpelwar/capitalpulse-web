import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { formatChartMoney, TimeSeriesChart } from '@/design/charts';
import { useDisplayCurrency } from '@/hooks/useDisplayCurrency';
import { isAbortError } from '@/lib/api/errors';
import { analyticsService } from '@/services/analytics';
import type {
  Allocation,
  AnalyticsSummary,
  HistoryRange,
  NetWorthHistory,
  NetWorthPoint,
  Performance,
} from '@/types/analytics';
import type { CurrencyCode } from '@/types/currency';
import { historySubtitle } from '@/features/overview/components/netWorthHistorySubtitle';
import { convertMixedCurrencyTotals } from '@/utils/currencyTotals';

const HISTORY_RANGES: readonly HistoryRange[] = ['1M', '3M', '6M', '1Y'];
export const NET_WORTH_CHART_HEIGHT = 280;

interface NetWorthTrendChartProps {
  summary?: AnalyticsSummary;
  allocation?: Allocation;
  performance?: Performance | null;
  currency?: CurrencyCode;
}

interface HistoryRequestResult {
  range: HistoryRange;
  currency: CurrencyCode;
  history: NetWorthHistory | null;
  failed: boolean;
}

/**
 * Net-worth area chart. Plots server history for the display currency.
 * Never draws a made-up curve: with no history it says why instead.
 */
const NetWorthTrendChart = ({
  summary,
  allocation,
  performance,
  currency,
}: NetWorthTrendChartProps) => {
  const { displayCurrency, convertAmount } = useDisplayCurrency(currency);
  const [range, setRange] = useState<HistoryRange>('1Y');
  const [result, setResult] = useState<HistoryRequestResult | null>(null);

  const converted = useMemo(
    () =>
      convertMixedCurrencyTotals({
        summary,
        allocation,
        performance,
        displayCurrency,
        convertAmount,
      }),
    [summary, allocation, performance, displayCurrency, convertAmount],
  );

  useEffect(() => {
    const controller = new AbortController();
    const requestedRange = range;
    const requestedCurrency = displayCurrency;
    let cancelled = false;

    analyticsService
      .getHistory(requestedRange, requestedCurrency, controller.signal)
      .then((data) => {
        if (cancelled || controller.signal.aborted) return;
        if (data === undefined) {
          console.error('Failed to load net worth history: empty response');
        }
        const matches = isUsableHistory(data, requestedRange, requestedCurrency);
        if (data && Array.isArray(data.points) && data.points.length > 0 && !matches) {
          console.error('Net worth history did not match the requested currency or range', data);
        }
        setResult({
          range: requestedRange,
          currency: requestedCurrency,
          history: matches ? data : null,
          failed: false,
        });
      })
      .catch((error: unknown) => {
        if (cancelled || controller.signal.aborted || isAbortError(error)) return;
        console.error('Failed to load net worth history:', error);
        setResult({
          range: requestedRange,
          currency: requestedCurrency,
          history: null,
          failed: true,
        });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [range, displayCurrency]);

  const matched =
    result && result.range === range && result.currency === displayCurrency ? result : null;
  const status: 'loading' | 'ready' | 'empty' | 'error' =
    matched == null
      ? 'loading'
      : matched.history
        ? 'ready'
        : matched.failed
          ? 'error'
          : 'empty';

  const series = useMemo(
    () => (status === 'ready' && matched?.history ? plotHistory(matched.history) : []),
    [status, matched],
  );

  // Nothing to show at all (no holdings): leave the card out, as before.
  if (status === 'empty' && converted.totalValue === 0) return null;

  const positive = converted.dayChangePercentage >= 0;
  const baseSubtitle =
    status === 'ready' && matched?.history
      ? historySubtitle(matched.history)
      : status === 'loading'
        ? 'Loading history…'
        : 'No history yet';
  // Cash balances have no history yet, so the chart and this total are investments only.
  const subtitle =
    converted.cashValue !== 0 ? `${baseSubtitle} · Investments only, cash not included` : baseSubtitle;

  return (
    <div
      className="bg-cp-card rounded-cp-md border border-cp-border p-6"
      aria-busy={status === 'loading'}
    >
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-medium text-cp-text tracking-tight">Net worth trend</h2>
          <p className="text-[14px] text-cp-muted mt-1">{subtitle}</p>
        </div>
        <div className="flex flex-col items-end gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Net worth range">
            {HISTORY_RANGES.map((option) => (
              <Button
                key={option}
                type="button"
                size="sm"
                variant={option === range ? 'primary' : 'secondary'}
                aria-pressed={option === range}
                onClick={() => setRange(option)}
              >
                {option}
              </Button>
            ))}
          </div>
          <p className="text-[22px] font-medium text-cp-text tabular-nums tracking-tight">
            {formatChartMoney(converted.totalValue, displayCurrency)}
          </p>
        </div>
      </div>

      {status !== 'ready' ? (
        <div
          className="flex items-center justify-center px-6 text-center text-sm text-cp-muted border border-cp-border rounded-cp bg-cp-canvas"
          style={{ height: NET_WORTH_CHART_HEIGHT }}
          role={status === 'loading' ? undefined : 'status'}
        >
          {status === 'loading'
            ? 'Loading history…'
            : status === 'error'
              ? 'Could not load your history. Try again in a few minutes.'
              : 'History appears once prices for your holdings have loaded, usually a few minutes after you link an account.'}
        </div>
      ) : (
        <TimeSeriesChart
          data={series}
          height={NET_WORTH_CHART_HEIGHT}
          positive={positive}
          currency={displayCurrency}
        />
      )}
    </div>
  );
};

function isUsableHistory(
  data: NetWorthHistory | undefined,
  range: HistoryRange,
  currency: string,
): data is NetWorthHistory {
  return (
    data != null &&
    data.currency === currency &&
    data.range === range &&
    Array.isArray(data.points) &&
    data.points.length > 0
  );
}

/** Map server points onto Lightweight Charts' `time` field. Values stay as returned. */
function plotHistory(history: NetWorthHistory): NetWorthPoint[] {
  return [...history.points]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((point) => ({
      time: point.date,
      value: point.value,
    }));
}

export default NetWorthTrendChart;
