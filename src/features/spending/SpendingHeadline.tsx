import { useMemo, useState, type ReactNode } from 'react';
import { Segmented } from '@/design/Segmented';
import { TimeBarChart, type TimeBarDatum } from '@/design/charts';
import { HideAmountsToggle } from '@/design/HideAmountsToggle';
import { AppIcon } from '@/design/Icons';
import { spendDifference } from '@/features/spending/chartReadout';
import { formatMonthDelta, formatMoney, formatShortDate } from '@/features/spending/format';
import { addDays, formatShortRange, type DayTotal, type SpendingView } from '@/features/spending/spendingView';

interface Delta {
  text: string;
  direction: 'more' | 'less' | 'same' | 'none';
}

/** Change against the previous period, as words. Spending less is the good direction. */
function spendDelta(view: SpendingView): Delta | null {
  const { currency } = view;
  if (view.mode === 'legacy') {
    return formatMonthDelta(view.spend, view.previousSpend, currency);
  }
  const previous = view.previous;
  if (!previous) return null;
  const range = formatShortRange(previous.from, previous.to);
  if (previous.coverage === 'none' || view.previousSpend === null) {
    return { text: 'Nothing earlier to compare with yet', direction: 'none' };
  }
  if (previous.coverage === 'partial') {
    return {
      text: `Your history covers only part of ${range} (${formatMoney(view.previousSpend, currency, { whole: true })} on record), so there is no fair comparison yet`,
      direction: 'none',
    };
  }
  const diff = view.spend - view.previousSpend;
  if (Math.abs(diff) < 0.005) return { text: `Same as ${range}`, direction: 'same' };
  const amount = formatMoney(Math.abs(diff), currency, { whole: true });
  const percent =
    view.previousSpend > 0 ? ` (${Math.abs(Math.round((diff / view.previousSpend) * 100))}%)` : '';
  return diff > 0
    ? { text: `${amount} more than ${range}${percent}`, direction: 'more' }
    : { text: `${amount} less than ${range}${percent}`, direction: 'less' };
}

function cumulative(days: readonly DayTotal[]): number[] {
  let run = 0;
  return days.map((day) => {
    run += Math.max(0, day.total);
    return run;
  });
}

/**
 * Running total over the period against the previous one, on the shared time
 * chart: the read-out follows the pointer with the total reached by that day.
 */
function RunningTotal({ view }: { view: SpendingView }) {
  const { daily, previousDaily, currency } = view;
  const data = useMemo<TimeBarDatum[]>(() => {
    const current = cumulative(daily);
    const previous = previousDaily ? cumulative(previousDaily) : [];
    return daily.map((day, i) => ({
      time: day.date,
      title: `By ${formatShortDate(day.date)}`,
      value: current[i] ?? 0,
      compare: previous[i] ?? null,
    }));
  }, [daily, previousDaily]);

  const last = data[data.length - 1];
  if (data.length < 2 || !last) return null;
  const previousEnd = previousDaily && previousDaily.length > 0 ? (cumulative(previousDaily).at(-1) ?? 0) : null;
  if (!(Math.max(last.value, previousEnd ?? 0) > 0)) return null;
  // At rest the read-out repeats the headline's own totals (refunds can make the days add up differently).
  const summary = {
    title: 'Running total',
    value: view.spend,
    compare: previousEnd === null ? null : (view.previousSpend ?? previousEnd),
  };

  return (
    <div data-testid="running-total">
      <TimeBarChart
        variant="area"
        ariaLabel={`Running total, ${view.seriesLabel}`}
        data={data}
        formatValue={(value) => formatMoney(value, currency)}
        formatAxisValue={(value) => formatMoney(value, currency, { whole: true })}
        seriesLabel={`${view.seriesLabel}, running total`}
        compareLabel={view.compareLabel}
        summary={summary}
        describeDifference={spendDifference(currency)}
        height={190}
      />
    </div>
  );
}

interface Tile {
  key: string;
  label: string;
  value: ReactNode;
  note: ReactNode;
  testId?: string;
}

function purchases(count: number): string {
  return `${count} ${count === 1 ? 'purchase' : 'purchases'}`;
}

function buildTiles(view: SpendingView): Tile[] {
  const { currency } = view;
  const tiles: Tile[] = [];

  if (view.today) {
    tiles.push({
      key: 'today',
      label: 'Today',
      value: formatMoney(view.today.total, currency),
      note: purchases(view.today.count),
      testId: 'today-total',
    });
  }
  if (view.week) {
    tiles.push({
      key: 'week',
      label: 'Last 7 days',
      value: formatMoney(view.week.total, currency),
      note: purchases(view.week.count),
      testId: 'week-total',
    });
  }

  if (view.period && view.period.days > 0) {
    const days = view.period.days;
    const average = view.spend / days;
    const previousAverage =
      view.previous && view.previous.coverage === 'full' && view.previousSpend !== null && view.previous.days > 0
        ? view.previousSpend / view.previous.days
        : null;
    tiles.push({
      key: 'average',
      label: 'Daily average',
      value: formatMoney(average, currency, { whole: true }),
      note:
        previousAverage !== null
          ? `${view.compareLabel} was ${formatMoney(previousAverage, currency, { whole: true })} a day`
          : `Over ${days} ${days === 1 ? 'day' : 'days'}`,
      testId: 'daily-average',
    });

    if (view.preset === 'this_month' && days >= 3) {
      const first = `${view.period.from.slice(0, 8)}01`;
      const nextMonth = addDays(first, 32).slice(0, 8) + '01';
      const lastDay = addDays(nextMonth, -1);
      const daysInMonth = Number(lastDay.slice(8, 10));
      tiles.push({
        key: 'pace',
        label: 'On pace for',
        value: formatMoney(average * daysInMonth, currency, { whole: true }),
        note: `by ${formatShortDate(lastDay)}, at the daily average so far`,
        testId: 'on-pace',
      });
    } else {
      const biggest = view.daily.reduce<DayTotal | null>(
        (best, day) => (best === null || day.total > best.total ? day : best),
        null,
      );
      if (biggest && biggest.total > 0) {
        tiles.push({
          key: 'biggest',
          label: 'Biggest day',
          value: formatMoney(biggest.total, currency, { whole: true }),
          note: formatShortDate(biggest.date),
        });
      }
    }

  }

  if (view.moneyIn && view.moneyIn.total > 0) {
    const moneyIn = view.moneyIn.total;
    const left = moneyIn - view.spend;
    const kept = Math.round((left / moneyIn) * 100);
    tiles.push({
      key: 'left-over',
      label: left >= 0 ? 'Left over so far' : 'Spent more than came in',
      value: formatMoney(Math.abs(left), currency, { whole: true }),
      note:
        left >= 0
          ? `of ${formatMoney(moneyIn, currency, { whole: true })} in · ${kept}% kept`
          : `${formatMoney(moneyIn, currency, { whole: true })} came in · transfers left out`,
      testId: 'left-over',
    });
  }
  return tiles;
}

type ChartKind = 'running' | 'daily';

interface SpendingHeadlineProps {
  view: SpendingView;
  /** The day-by-day bars, shown in place of the running total when picked. */
  dayByDay?: ReactNode;
}

/**
 * One card the page leads with: the total, its change against the previous
 * period, a few supporting figures, and one chart that switches between the
 * running total and the day-by-day bars.
 */
export function SpendingHeadline({ view, dayByDay }: SpendingHeadlineProps) {
  const delta = spendDelta(view);
  const tiles = buildTiles(view);
  const [picked, setPicked] = useState<ChartKind>('running');
  const tone =
    delta?.direction === 'more' ? 'text-cp-loss' : delta?.direction === 'less' ? 'text-cp-gain' : 'text-cp-muted';
  const canRun = view.mode === 'period' && view.daily.length >= 2;
  const kind: ChartKind = canRun && (picked === 'running' || !dayByDay) ? 'running' : 'daily';
  const hasChart = canRun || Boolean(dayByDay);

  return (
    <section
      aria-label="Spending totals"
      className={`grid min-w-0 gap-x-8 gap-y-5 rounded-cp-md border border-cp-border bg-cp-card p-4 sm:p-5 ${
        hasChart ? 'lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]' : ''
      }`}
    >
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-cp-muted">{view.headlineLabel}</div>
        <div className="mt-1 flex items-center gap-2">
          <div
            className="min-w-0 text-[36px] font-medium leading-tight tracking-tight text-cp-text tabular-nums sm:text-[44px]"
            data-testid="month-total"
          >
            {formatMoney(view.spend, view.currency)}
          </div>
          <HideAmountsToggle variant="inline" size={20} />
        </div>
        {delta ? (
          <div className={`mt-1 flex items-start gap-1.5 text-sm tabular-nums ${tone}`} data-testid="month-delta">
            {delta.direction === 'more' || delta.direction === 'less' ? (
              <AppIcon
                name={delta.direction === 'more' ? 'arrowUp' : 'arrowDown'}
                size={14}
                color="currentColor"
                className="mt-[3px] shrink-0"
              />
            ) : null}
            <span className="min-w-0">{delta.text}</span>
          </div>
        ) : null}

        {tiles.length > 0 ? (
          <dl className="m-0 mt-4 grid min-w-0 grid-cols-2 gap-x-6 gap-y-3 border-t border-cp-border pt-4 sm:grid-cols-3">
            {tiles.map((tile) => (
              <div key={tile.key} className="flex min-w-0 flex-col gap-0.5">
                <dt className="text-xs font-medium text-cp-muted">{tile.label}</dt>
                <dd
                  className="m-0 truncate text-lg font-medium leading-tight text-cp-text tabular-nums"
                  data-testid={tile.testId}
                >
                  {tile.value}
                </dd>
                <dd className="m-0 text-xs text-cp-muted">{tile.note}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>

      {hasChart ? (
        <div className="min-w-0">
          {canRun && dayByDay ? (
            <div className="mb-2 flex justify-end">
              <Segmented<ChartKind>
                ariaLabel="Chart"
                size="sm"
                value={kind}
                onChange={setPicked}
                options={[
                  { value: 'running', label: 'Running total' },
                  { value: 'daily', label: 'Day by day' },
                ]}
              />
            </div>
          ) : null}
          {kind === 'running' ? <RunningTotal view={view} /> : dayByDay}
        </div>
      ) : null}
    </section>
  );
}
