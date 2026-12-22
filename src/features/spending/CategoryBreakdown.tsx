import { useState } from 'react';
import { CategoryIcon } from '@/design/EntityIcon';
import { DonutChart } from '@/design/charts/DonutChart';
import { dataColorVar } from '@/design/dataColors';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { formatMoney } from '@/features/spending/format';
import type { PeriodCategoryTotal } from '@/features/spending/periodContract';

interface CategoryBreakdownProps {
  items: readonly PeriodCategoryTotal[];
  currency: string;
  visuals: CategoryVisuals;
  /** Name of the previous period, for the change ("November"). */
  compareLabel: string;
  selected: string | null;
  /** Called with the category, or null to clear. */
  onSelect: (category: string | null) => void;
  /** Rows listed before "+N more categories". Left out: every row. */
  limit?: number;
}

function Change({ row, currency, compareLabel }: { row: PeriodCategoryTotal; currency: string; compareLabel: string }) {
  if (row.previousTotal === null) return null;
  const diff = row.total - row.previousTotal;
  if (row.previousTotal === 0 && row.total > 0) {
    return <span data-testid="category-delta">nothing in {compareLabel}</span>;
  }
  if (Math.abs(diff) < 0.5) return <span data-testid="category-delta">same as {compareLabel}</span>;
  const up = diff > 0;
  return (
    <span data-testid="category-delta" className={up ? 'text-cp-loss' : 'text-cp-gain'}>
      <span aria-hidden="true">{up ? '▲' : '▼'} </span>
      {formatMoney(Math.abs(diff), currency, { whole: true })} {up ? 'more' : 'less'} than {compareLabel}
    </span>
  );
}

/**
 * Where the money went, by category: a ring and one row per category with
 * its change against the previous period. A row is a toggle that opens the
 * category: its months, what is inside it, and only its purchases.
 */
export function CategoryBreakdown({ items, currency, visuals, compareLabel, selected, onSelect, limit }: CategoryBreakdownProps) {
  const [expanded, setExpanded] = useState(false);
  if (items.length === 0) {
    return <p className="m-0 text-sm text-cp-muted">No spending in this period.</p>;
  }
  const positive = items.reduce((sum, row) => sum + Math.max(0, row.total), 0);
  const hidden = limit === undefined ? 0 : Math.max(0, items.length - limit);
  // The opened category stays in sight although it is past the limit.
  const shown =
    expanded || hidden === 0 || limit === undefined
      ? items
      : [...items.slice(0, limit), ...items.slice(limit).filter((row) => row.category === selected)];

  return (
    <div className="min-w-0">
      {positive > 0 ? (
        <div className="mb-2 flex justify-center" data-testid="category-ring">
          <DonutChart
            data={items
              .filter((row) => row.total > 0)
              .map((row) => ({
                name: visuals.label(row.category),
                value: row.total,
                color: dataColorVar(visuals.slot(row.category)),
              }))}
            nameKey="name"
            valueKey="value"
            size={132}
            thickness={13}
            formatValue={(value) => formatMoney(value, currency, { whole: true })}
          />
        </div>
      ) : null}
      <ul className="m-0 flex list-none flex-col p-0" aria-label="Spending by category">
        {shown.map((row) => {
          const label = visuals.label(row.category);
          const on = selected === row.category;
          const share = positive > 0 && row.total > 0 ? Math.round((row.total / positive) * 100) : 0;
          return (
            <li key={row.category} data-testid={`category-row-${row.category}`} className="border-b border-cp-border last:border-b-0">
              <button
                type="button"
                aria-pressed={on}
                title={on ? `Close ${label}` : `Open ${label}`}
                onClick={() => onSelect(on ? null : row.category)}
                className={`flex min-h-[52px] w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors duration-150 ${
                  on ? 'bg-cp-accent-soft' : 'bg-transparent hover:bg-cp-canvas'
                }`}
              >
                <CategoryIcon name={label} slot={visuals.slot(row.category)} size="lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-cp-text">{label}</span>
                  <span className="block text-xs text-cp-muted">
                    {row.count} {row.count === 1 ? 'purchase' : 'purchases'}
                    {row.previousTotal !== null ? ' · ' : ''}
                    <Change row={row} currency={currency} compareLabel={compareLabel} />
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-medium text-cp-text tabular-nums">
                    {formatMoney(row.total, currency, { whole: true })}
                  </span>
                  <span className="block text-xs text-cp-muted tabular-nums">{share}%</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {hidden > 0 ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
          className="mt-1 inline-flex min-h-10 items-center rounded-md bg-transparent px-2 text-[13px] font-medium text-cp-accent hover:underline md:min-h-8"
        >
          {expanded ? 'Show fewer' : `+${hidden} more ${hidden === 1 ? 'category' : 'categories'}`}
        </button>
      ) : null}
    </div>
  );
}
