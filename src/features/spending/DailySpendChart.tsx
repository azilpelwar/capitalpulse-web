import { useMemo, useState } from 'react';
import { TimeBarChart, type TimeBarDatum, type TimeBarSummary } from '@/design/charts';
import { Segmented } from '@/design/Segmented';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { purchasesNote, spendDifference } from '@/features/spending/chartReadout';
import { formatMoney } from '@/features/spending/format';
import {
  bucketDaily,
  bucketPurchaseCounts,
  categoryDaily,
  defaultChartUnit,
  formatRange,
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
 * Spend per day (or week / month on long ranges) as bars, with the previous
 * period as a muted line. The read-out above the plot follows the pointer
 * (mouse, touch or arrow keys): date, amount, the previous period's amount,
 * the difference and the number of purchases.
 */
export function DailySpendChart({ view, visuals, category }: DailySpendChartProps) {
  const dayCount = view.daily.length;
  const units = allowedUnits(dayCount);
  const [picked, setPicked] = useState<ChartUnit | null>(null);
  const fallback = defaultChartUnit(dayCount);
  const unit = picked && units.includes(picked) ? picked : units.includes(fallback) ? fallback : (units[0] as ChartUnit);

  if (dayCount === 0) {
    return <p className="m-0 text-sm text-cp-muted">No daily data yet.</p>;
  }
  return <SpendBars view={view} visuals={visuals} category={category} unit={unit} units={units} onUnit={setPicked} />;
}

interface SpendBarsProps extends DailySpendChartProps {
  unit: ChartUnit;
  units: ChartUnit[];
  onUnit: (unit: ChartUnit) => void;
}

function SpendBars({ view, visuals, category, unit, units, onUnit }: SpendBarsProps) {
  // One category needs every purchase of the range; without them the bars stay on the total.
  const categoryShown = category !== null && !view.transactionsPartial ? category : null;
  const { daily, previousDaily, transactions, transactionsPartial, currency } = view;

  const { data, total, activeBuckets, purchaseCount } = useMemo(() => {
    const buckets =
      categoryShown !== null
        ? bucketDaily(categoryDaily(daily, transactions, categoryShown), null, unit)
        : bucketDaily(daily, previousDaily, unit);
    // Purchases per bar need the full list; with a cut list the count is left out.
    const counts = transactionsPartial ? null : bucketPurchaseCounts(daily, transactions, unit, categoryShown);
    const marks: TimeBarDatum[] = buckets.map((bucket, index) => ({
      time: bucket.key,
      title: bucket.title,
      label: bucket.label,
      value: bucket.value,
      compare: bucket.compare,
      note: counts ? purchasesNote(counts[index] ?? 0) : null,
    }));
    return {
      data: marks,
      total: buckets.reduce((sum, b) => sum + Math.max(0, b.value), 0),
      activeBuckets: buckets.filter((b) => b.value > 0).length,
      purchaseCount: counts ? counts.reduce((sum, n) => sum + n, 0) : null,
    };
  }, [daily, previousDaily, transactions, transactionsPartial, categoryShown, unit]);

  const average = data.length > 0 ? total / data.length : 0;
  const label = categoryShown !== null ? visuals.label(categoryShown) : null;
  const compareTotal = data.some((d) => d.compare != null)
    ? data.reduce((sum, d) => sum + Math.max(0, d.compare ?? 0), 0)
    : null;
  const first = daily[0];
  const last = daily[daily.length - 1];
  // The whole range: the API's own totals when the bars show everything (refunds can
  // make them differ from the sum of the days), otherwise what the bars add up to.
  const wholePeriod = categoryShown === null && view.mode === 'period';
  const summary: TimeBarSummary = {
    title: first && last ? formatRange(first.date, last.date) : view.seriesLabel,
    value: wholePeriod ? view.spend : total,
    compare: wholePeriod && previousDaily ? view.previousSpend : compareTotal,
    note: wholePeriod ? purchasesNote(view.count) : purchaseCount !== null ? purchasesNote(purchaseCount) : null,
  };

  return (
    <div className="min-w-0" data-testid="daily-chart">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="m-0 min-w-0 text-xs text-cp-muted" data-testid="daily-chart-note">
          {label !== null ? (
            <>
              Showing {label}: {formatMoney(total, currency, { whole: true })} on {activeBuckets}{' '}
              {activeBuckets === 1 ? UNIT_NOUN[unit] : `${UNIT_NOUN[unit]}s`}.
            </>
          ) : (
            <>
              Average {formatMoney(average, currency, { whole: true })} a {UNIT_NOUN[unit]}. Point at a bar, or drag
              across on a phone, for that {UNIT_NOUN[unit]}.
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
            onChange={onUnit}
            className="[&>button]:min-h-10"
          />
        ) : null}
      </div>
      <TimeBarChart
        ariaLabel={label !== null ? `${label} spending by ${UNIT_NOUN[unit]}` : `Spending by ${UNIT_NOUN[unit]}`}
        data={data}
        formatValue={(value) => formatMoney(value, currency)}
        formatAxisValue={(value) => formatMoney(value, currency, { whole: true })}
        slot={categoryShown !== null ? visuals.slot(categoryShown) : 1}
        seriesLabel={label ?? view.seriesLabel}
        compareLabel={view.compareLabel}
        summary={summary}
        describeDifference={spendDifference(currency)}
        customTicks={unit !== 'day'}
        height={240}
      />
    </div>
  );
}
