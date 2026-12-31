import { useState } from 'react';
import { BarChart } from '@/design/charts';
import { Segmented } from '@/design/Segmented';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { DailySpendChart } from '@/features/spending/DailySpendChart';
import { formatMoney } from '@/features/spending/format';
import type { SpendingMonthly } from '@/features/spending/periodContract';
import { SectionCard } from '@/features/spending/SectionCard';
import { monthTitle, type SpendingView } from '@/features/spending/spendingView';

const MONTHS = 6;

/** Spent and income month by month, or the days of the period on screen. */
export function SpendingTrend({ view, monthly, visuals }: { view: SpendingView; monthly: SpendingMonthly | null; visuals: CategoryVisuals }) {
  const [picked, setPicked] = useState<'months' | 'days'>('months');
  // Without the monthly totals (older backend) the days are all there is.
  const mode = monthly ? picked : 'days';
  const first = monthly ? Math.max(0, monthly.months.length - MONTHS) : 0;
  return (
    <SectionCard
      title={mode === 'months' ? 'Month by month' : 'Day by day'}
      testId="spending-trend"
      actions={
        monthly ? (
          <Segmented
            ariaLabel="Trend by"
            size="sm"
            value={mode}
            onChange={setPicked}
            options={[
              { value: 'months', label: 'Months' },
              { value: 'days', label: 'Days' },
            ]}
            className="[&>button]:min-h-10"
          />
        ) : undefined
      }
    >
      {mode === 'months' && monthly ? (
        <BarChart
          ariaLabel="Spending and income by month"
          height={240}
          data={monthly.months.slice(first).map((month, i) => ({
            key: month,
            label: monthTitle(month).slice(0, 3),
            title: monthTitle(month),
            value: monthly.totals[first + i] ?? 0,
            compare: monthly.income?.[first + i] ?? null,
          }))}
          formatValue={(value) => formatMoney(value, monthly.currency, { whole: true })}
          seriesLabel="Spent"
          compareLabel="Income"
        />
      ) : (
        <DailySpendChart key={`${view.daily[0]?.date ?? ''}:${view.daily.length}`} view={view} visuals={visuals} category={null} />
      )}
    </SectionCard>
  );
}
