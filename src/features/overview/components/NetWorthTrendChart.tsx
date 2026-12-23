import { useCallback, useEffect, useMemo, useState } from 'react';
import { TimeSeriesChart } from '@/design/charts';
import { Flag } from '@/design/Flag';
import { Segmented } from '@/design/Segmented';
import { useDisplayCurrency } from '@/hooks/useDisplayCurrency';
import { isAbortError } from '@/lib/api/errors';
import { analyticsService } from '@/services/analytics';
import type {
  Allocation,
  AnalyticsSummary,
  HistoryRange,
  NetWorthHistory,
  NetWorthHistoryPoint,
  NetWorthPoint,
  NetWorthPointSource,
  Performance,
} from '@/types/analytics';
import type { CurrencyCode } from '@/types/currency';
import { historySubtitle } from '@/features/overview/components/netWorthHistorySubtitle';
import { OverviewCard, SEGMENTED_TOUCH } from '@/features/overview/components/OverviewCard';
import {
  formatDay,
  formatMoney,
  formatSignedMoney,
  gainLossClass,
} from '@/features/overview/overviewFormat';
import { convertMixedCurrencyTotals } from '@/utils/currencyTotals';

const HISTORY_RANGES: readonly HistoryRange[] = ['1M', '3M', '6M', '1Y'];
const RANGE_OPTIONS = HISTORY_RANGES.map((range) => ({ value: range, label: range }));
export const NET_WORTH_CHART_HEIGHT = 280;

const SOURCE_LABEL: Record<NetWorthPointSource, string> = {
  actual: 'Actual',
  rebuilt: 'Rebuilt from transactions',
  estimated: 'Estimated',
};

interface NetWorthTrendChartProps {
  summary?: AnalyticsSummary;
  allocation?: Allocation;
  performance?: Performance | null;
  currency?: CurrencyCode;
  /** Inside the Overview hero card: no card of its own around it. */
  embedded?: boolean;
}

interface HistoryRequestResult {
  range: HistoryRange;
  currency: CurrencyCode;
  history: NetWorthHistory | null;
  failed: boolean;
}

function pointSource(point: NetWorthHistoryPoint): NetWorthPointSource {
  return point.source ?? (point.estimated ? 'estimated' : 'actual');
}

/**
 * Net worth trend on TradingView Lightweight Charts. Plots the server history
 * for the display currency as returned (its last point is today's total), and
 * never draws a made-up curve: with no history it says why instead.
 * The headline follows the pointer: hover, or tap on a phone, to read a day.
 */
const NetWorthTrendChart = ({ summary, allocation, performance, currency, embedded = false }: NetWorthTrendChartProps) => {
  const { displayCurrency, convertAmount, canConvert } = useDisplayCurrency(currency);
  const [range, setRange] = useState<HistoryRange>('1Y');
  const [result, setResult] = useState<HistoryRequestResult | null>(null);
  const [hoverDate, setHoverDate] = useState<string | null>(null);

  const converted = useMemo(
    () =>
      convertMixedCurrencyTotals({
        summary,
        allocation,
        performance,
        displayCurrency,
        convertAmount,
        canConvert,
      }),
    [summary, allocation, performance, displayCurrency, convertAmount, canConvert],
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

  const points = useMemo(
    () =>
      status === 'ready' && matched?.history
        ? [...matched.history.points].sort((a, b) => a.date.localeCompare(b.date))
        : [],
    [status, matched],
  );
  // Map server points onto Lightweight Charts' `time` field. Values stay as returned.
  const series = useMemo<NetWorthPoint[]>(
    () => points.map((point) => ({ time: point.date, value: point.value })),
    [points],
  );

  const onHover = useCallback((point: NetWorthPoint | null) => setHoverDate(point?.time ?? null), []);

  // Nothing to show at all (no holdings): leave the card out, as before.
  if (status === 'empty' && converted.totalValue === 0) return null;

  const first = points[0];
  const last = points[points.length - 1];
  const hovered = hoverDate ? (points.find((point) => point.date === hoverDate) ?? null) : null;

  // Today's total: the history's own last point, which the server keeps equal to the summary.
  const todayValue =
    status === 'ready' ? (matched?.history?.current?.value ?? last?.value ?? converted.totalValue) : converted.totalValue;
  const shown = hovered ?? null;
  const headlineValue = shown ? shown.value : todayValue;
  const change = first ? (shown ? shown.value : todayValue) - first.value : null;
  const changePercent = first && first.value > 0 && change != null ? (change / first.value) * 100 : null;
  const rangeUp = first && last ? last.value >= first.value : converted.dayChangePercentage >= 0;

  const baseSubtitle =
    status === 'ready' && matched?.history
      ? historySubtitle(matched.history)
      : status === 'loading'
        ? 'Loading history…'
        : 'No history yet';
  // Cash balances have no history yet, so the chart and this total are investments only.
  const subtitle = [
    baseSubtitle,
    first ? 'Deposits and withdrawals included' : null,
    converted.cashValue !== 0 ? 'Cash balances are not in this line' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <OverviewCard
      title="Investments over time"
      aria-busy={status === 'loading'}
      className={embedded ? '!rounded-none !border-0 !bg-transparent !p-0' : ''}
      actions={
        <Segmented
          ariaLabel="Chart range"
          size="md"
          options={RANGE_OPTIONS}
          value={range}
          onChange={(next) => {
            setHoverDate(null);
            setRange(next);
          }}
          className={SEGMENTED_TOUCH}
        />
      }
    >
      {/*
        Everything here keeps its height while the pointer reads the chart: if a
        line came or went, the chart would move under the pointer, lose it, move
        back, and flicker. So the date has a line of its own that never wraps.
      */}
      <div className="-mt-1 flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 sm:flex-nowrap sm:whitespace-nowrap">
          <span
            data-testid="trend-headline"
            className="text-2xl font-medium leading-8 tracking-tight text-cp-text tabular-nums"
          >
            {formatMoney(headlineValue, displayCurrency)}
          </span>
          {change != null && (
            <span className={`text-sm font-medium tabular-nums ${gainLossClass(change)}`}>
              {change > 0 ? '▲ ' : change < 0 ? '▼ ' : ''}
              {formatSignedMoney(change, displayCurrency)}
              {changePercent != null ? ` (${Math.abs(changePercent).toFixed(1)}%)` : ''}
            </span>
          )}
        </div>
        {first && (
          <div data-testid="trend-dates" className="flex h-6 items-center gap-2.5 overflow-hidden whitespace-nowrap text-[13px] text-cp-muted">
            <span className="min-w-0 truncate">
              {shown ? `${formatDay(first.date)} to ${formatDay(shown.date)}` : `since ${formatDay(first.date)}`}
            </span>
            {shown && pointSource(shown) !== 'actual' && <Flag>{SOURCE_LABEL[pointSource(shown)]}</Flag>}
          </div>
        )}
        <p className="m-0 text-[13px] leading-5 text-cp-muted">{subtitle}</p>
      </div>

      {status !== 'ready' ? (
        <div
          className="flex items-center justify-center rounded-cp border border-cp-border bg-cp-canvas px-6 text-center text-sm text-cp-muted"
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
        <div onMouseLeave={() => setHoverDate(null)} onBlur={() => setHoverDate(null)}>
          <TimeSeriesChart
            data={series}
            height={NET_WORTH_CHART_HEIGHT}
            positive={rangeUp}
            currency={displayCurrency}
            ariaLabel={`Investments over ${range}`}
            onHover={onHover}
          />
          <div className="mt-2 flex items-center justify-between gap-3 text-xs text-cp-muted [@media(hover:none)]:min-h-10">
            <span className="hidden [@media(hover:hover)]:inline">Hover the chart to read any day.</span>
            <span className="[@media(hover:hover)]:hidden">Tap the chart to read any day.</span>
            {shown && (
              // Touch screens have no "pointer left the chart", so give a way back.
              <button
                type="button"
                onClick={() => setHoverDate(null)}
                className="inline-flex min-h-10 shrink-0 items-center rounded-md bg-transparent px-1 text-[13px] font-medium text-cp-accent hover:underline [@media(hover:hover)]:hidden"
              >
                Back to today
              </button>
            )}
          </div>
        </div>
      )}
    </OverviewCard>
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

export default NetWorthTrendChart;
