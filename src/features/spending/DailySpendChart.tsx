import { useState } from 'react';
import { BarChart, formatChartMoney } from '@/design/charts';
import { Segmented } from '@/design/Segmented';
import { dataColorVar } from '@/design/dataColors';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { formatMoney } from '@/features/spending/format';
import {
  bucketDaily,
  categoryDaily,
  defaultChartUnit,
  type ChartUnit,
  type SpendingView,
} from '@/features/spending/spendingView';

interface DailySpendChartProps {
  view: SpendingView;
  visuals: CategoryVisuals;
  /** Category picked in the breakdown; the bars then show that category only. */
  category: string | null;
}

const UNIT_LABEL: Record<ChartUnit, string> = { day: 'Days', week: 'Weeks', month: 'Months' };
const UNIT_NOUN: Record<ChartUnit, string> = { day: 'day', week: 'week', month: 'month' };

function allowedUnits(dayCount: number): ChartUnit[] {
  const units: ChartUnit[] = [];
  if (dayCount <= 92) units.push('day');
  if (dayCount >= 14) units.push('week');
  if (dayCount >= 60) units.push('month');
  return units.length > 0 ? units : ['day'];
}

/**
 * Spend per day (or week / month on long ranges) with the previous period
 * beside it. Values show on hover, focus or tap (shared BarChart).
 */
export function DailySpendChart({ view, visuals, category }: DailySpendChartProps) {
  const dayCount = view.daily.length;
  const units = allowedUnits(dayCount);
  const [picked, setPicked] = useState<ChartUnit | null>(null);
  const fallback = defaultChartUnit(dayCount);
  const unit = picked && units.includes(picked) ? picked : units.includes(fallback) ? fallback : (units[0] as ChartUnit);

  // One category needs every purchase of the range; without them the bars stay on the total.
  const categoryShown = category !== null && !view.transactionsPartial ? category : null;

  const buckets =
    categoryShown !== null
      ? bucketDaily(categoryDaily(view.daily, view.transactions, categoryShown), null, unit)
      : bucketDaily(view.daily, view.previousDaily, unit);

  if (dayCount === 0) {
    return <p className="m-0 text-sm text-cp-muted">No daily data yet.</p>;
  }

  const { currency } = view;
  const total = buckets.reduce((sum, b) => sum + Math.max(0, b.value), 0);
  const average = buckets.length > 0 ? total / buckets.length : 0;
  const activeDays = buckets.filter((b) => b.value > 0).length;
  const label = categoryShown !== null ? visuals.label(categoryShown) : null;

  return (
    <div className="min-w-0" data-testid="daily-chart">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="m-0 min-w-0 text-xs text-cp-muted" data-testid="daily-chart-note">
          {label !== null ? (
            <>
              Showing {label}: {formatMoney(total, currency, { whole: true })} on {activeDays}{' '}
              {activeDays === 1 ? UNIT_NOUN[unit] : `${UNIT_NOUN[unit]}s`}.
            </>
          ) : (
            <>
              Average {formatMoney(average, currency, { whole: true })} a {UNIT_NOUN[unit]}. Hover or tap a bar for the
              amounts.
            </>
          )}
          {category !== null && categoryShown === null ? ' The bars show every category.' : ''}
        </p>
        {units.length > 1 ? (
          <Segmented
            ariaLabel="Bar size"
            size="sm"
            options={units.map((value) => ({ value, label: UNIT_LABEL[value] }))}
            value={unit}
            onChange={setPicked}
            className="[&>button]:min-h-10"
          />
        ) : null}
      </div>
      <BarChart
        ariaLabel={label !== null ? `${label} spending by ${UNIT_NOUN[unit]}` : `Spending by ${UNIT_NOUN[unit]}`}
        data={buckets}
        formatValue={(value) => formatChartMoney(value, currency)}
        seriesLabel={label ?? view.seriesLabel}
        compareLabel={view.compareLabel}
        color={categoryShown !== null ? dataColorVar(visuals.slot(categoryShown)) : undefined}
        height={240}
      />
    </div>
  );
}
