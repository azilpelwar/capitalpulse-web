import { useState } from 'react';
import { BarChart } from '@/design/charts';
import { Segmented } from '@/design/Segmented';
import { formatMoney } from '@/features/spending/format';
import { buildTrend, defaultTrendUnit, noComparison, trendUnits } from '@/features/spending/overviewMath';
import type { SpendingReview } from '@/features/spending/periodContract';
import { SectionCard } from '@/features/spending/SectionCard';
import { monthTitle, type ChartUnit, type SpendingView } from '@/features/spending/spendingView';

const TITLE: Record<ChartUnit, string> = { day: 'Day by day', week: 'Week by week', month: 'Month by month' };
const LABEL: Record<ChartUnit, string> = { day: 'Days', week: 'Weeks', month: 'Months' };

interface SpendingTrendProps {
  view: SpendingView;
  review: SpendingReview | null;
  /** Merchants whose charges repeat. */
  regularKeys: ReadonlySet<string>;
  categoryLabel: (key: string) => string;
}

/** The dates on screen as bars, with what stands out in them. */
export function SpendingTrend({ view, review, regularKeys, categoryLabel }: SpendingTrendProps) {
  const dayCount = view.daily.length;
  const units = trendUnits(dayCount);
  const [picked, setPicked] = useState<ChartUnit | null>(null);
  const fallback = defaultTrendUnit(dayCount);
  const unit = picked && units.includes(picked) ? picked : units.includes(fallback) ? fallback : (units[0] as ChartUnit);
  const trend = buildTrend(view, unit, regularKeys, review?.missingStatements ?? []);
  const money = (n: number) => formatMoney(n, view.currency, { whole: true });
  const name = (bar: { key: string; title: string }) => (unit === 'month' ? monthTitle(bar.key.slice(0, 7)) : bar.title);

  const whole = trend.bars.filter((bar) => bar.whole);
  const facts: { title: string; text: string }[] = [];
  if (whole.length > 1 && trend.typical) {
    const high = whole.reduce((a, b) => (b.value > a.value ? b : a));
    if (high.value > 0) facts.push({ title: `Highest ${unit}: ${name(high)}`, text: `${money(high.value)}, against ${money(trend.typical.spent)} in a typical ${unit}.` });
    if (unit === 'month') {
      const best = whole.reduce((a, b) => ((b.compare ?? 0) - b.value > (a.compare ?? 0) - a.value ? b : a));
      const kept = (best.compare ?? 0) - best.value;
      if (kept > 0) facts.push({ title: `Saved the most: ${name(best)}`, text: `${money(kept)} of the ${money(best.compare ?? 0)} you earned.` });
    }
  }
  if (view.mode === 'period' && noComparison(view, review) === null) {
    const rose = view.byCategory
      .map((c) => ({ category: c.category, by: c.total - (c.previousTotal ?? c.total) }))
      .sort((a, b) => b.by - a.by)[0];
    if (rose && rose.by >= 1) facts.push({ title: `${categoryLabel(rose.category)} rose the most`, text: `${money(rose.by)} more than in ${view.compareLabel}.` });
  }

  return (
    <SectionCard
      title={TITLE[unit]}
      testId="spending-trend"
      note={
        <span data-testid="trend-note">
          {trend.typical
            ? `A typical ${unit}: ${trend.typical.income !== null ? `earned ${money(trend.typical.income)}, ` : ''}spent ${money(trend.typical.spent)}.`
            : `Pick a ${unit} to see it.`}
          {trend.regular >= 1 ? ` Rent and other payments that repeat (${money(trend.regular)}) aren't drawn here.` : ''}
        </span>
      }
      actions={
        units.length > 1 ? (
          <Segmented
            ariaLabel="Bar size"
            size="sm"
            value={unit}
            onChange={setPicked}
            options={units.map((value) => ({ value, label: LABEL[value] }))}
            className="[&>button]:min-h-10"
          />
        ) : undefined
      }
    >
      {trend.bars.length > 0 ? (
        <BarChart
          ariaLabel={`${unit === 'month' ? 'Spending and income' : 'Spending'} by ${unit}`}
          height={200}
          data={trend.bars.map((bar) => ({ ...bar, title: name(bar) }))}
          formatValue={money}
          seriesLabel="Spent"
          compareLabel="Earned"
        />
      ) : (
        <p className="m-0 text-sm text-cp-muted">No daily data yet.</p>
      )}
      {facts.length > 0 ? (
        <ul className="m-0 mt-4 grid list-none gap-3 border-t border-cp-border p-0 pt-3 sm:grid-cols-3" data-testid="trend-facts">
          {facts.map((fact) => (
            <li key={fact.title} className="min-w-0">
              <p className="m-0 text-sm font-medium text-cp-text">{fact.title}</p>
              <p className="m-0 mt-0.5 text-[13px] text-cp-muted">{fact.text}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </SectionCard>
  );
}
