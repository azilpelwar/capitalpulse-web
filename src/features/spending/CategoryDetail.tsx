import { useMemo, useState } from 'react';
import { CategoryIcon } from '@/design/EntityIcon';
import { AppIcon } from '@/design/Icons';
import { dataColorVar } from '@/design/dataColors';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { displayMerchant, formatMoney } from '@/features/spending/format';
import type { PeriodTransaction, SpendingMonthly } from '@/features/spending/periodContract';
import type { SpendingView } from '@/features/spending/spendingView';

interface CategoryDetailProps {
  category: string;
  visuals: CategoryVisuals;
  currency: string;
  /** What the category came to in the range on screen, and all spend in it. */
  total: number;
  periodSpend: number;
  /** Names the range ("This month"). */
  periodLabel: string;
  /** Purchases of the range (every category); the ones of this category say what is inside it. */
  transactions: readonly PeriodTransaction[];
  /** The same per merchant, from every purchase. null: only `transactions` can tell. */
  merchants: SpendingView['insideCategory'];
  /** Month-by-month totals. Null: not loaded, or the server does not have them (the bars are left out). */
  monthly: SpendingMonthly | null;
  /** The merchant the list is narrowed to, if any. */
  merchantKey: string | null;
  onMerchant: (merchantKey: string | null, label: string) => void;
  onClear: () => void;
}

const INSIDE_CHIPS = 5;

const monthName = (month: string, long = false) => {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 1970, (number ?? 1) - 1, 1));
  return date.toLocaleDateString('en-US', long ? { month: 'long', year: 'numeric', timeZone: 'UTC' } : { month: 'short', timeZone: 'UTC' });
};

/** What a category is made of: its merchants in the range, largest first. */
function insideCategory(
  transactions: readonly PeriodTransaction[],
  category: string,
): { merchantKey: string; merchant: string; total: number; count: number }[] {
  const groups = new Map<string, { merchantKey: string; merchant: string; total: number; count: number }>();
  for (const tx of transactions) {
    if (tx.category !== category) continue;
    const group = groups.get(tx.merchantKey) ?? { merchantKey: tx.merchantKey, merchant: tx.merchant, total: 0, count: 0 };
    group.total += tx.amount;
    group.count += 1;
    groups.set(tx.merchantKey, group);
  }
  return [...groups.values()].sort((a, b) => b.total - a.total || a.merchant.localeCompare(b.merchant));
}

/**
 * One category, opened above its purchases: what it came to in the range,
 * what a usual month is, its share of the spending, a bar per month with the
 * average as a dashed line, and the merchants inside it. Picking a merchant
 * narrows the purchases under it.
 */
export function CategoryDetail({
  category,
  visuals,
  currency,
  total,
  periodSpend,
  periodLabel,
  transactions,
  merchants,
  monthly,
  merchantKey,
  onMerchant,
  onClear,
}: CategoryDetailProps) {
  const [allInside, setAllInside] = useState(false);
  const label = visuals.label(category);
  const color = dataColorVar(visuals.slot(category));
  const inside = useMemo(
    () => merchants?.filter((row) => row.category === category) ?? insideCategory(transactions, category),
    [merchants, transactions, category],
  );
  const series = monthly?.categories.find((row) => row.category === category) ?? null;
  // A category with no row in the answer spent nothing in those months.
  const totals = monthly ? (series?.totals ?? monthly.months.map(() => 0)) : null;
  const average = monthly && monthly.averagedMonths > 0 ? (series?.monthlyAverage ?? 0) : null;
  const peak = totals ? Math.max(...totals, average ?? 0, 0) : 0;
  const share = periodSpend > 0 && total > 0 ? Math.round((total / periodSpend) * 100) : null;
  const chips = allInside ? inside : inside.filter((row, index) => index < INSIDE_CHIPS || row.merchantKey === merchantKey);
  const moreInside = inside.length - chips.length;

  return (
    <section
      aria-label={`${label} in detail`}
      data-testid="category-detail"
      className="flex min-w-0 flex-col gap-3 border-b border-cp-border bg-cp-canvas/50 px-4 py-4 sm:px-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <CategoryIcon name={label} icon={visuals.icon(category)} slot={visuals.slot(category)} size="lg" />
          <h3 className="m-0 truncate text-base font-medium tracking-tight text-cp-text">{label}</h3>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex min-h-10 items-center gap-1 rounded-md bg-transparent px-1 text-[13px] font-medium text-cp-accent hover:underline md:min-h-8"
        >
          <AppIcon name="close" size={13} color="currentColor" />
          Clear
        </button>
      </div>

      <dl className="m-0 grid grid-cols-3 gap-3">
        <div className="min-w-0">
          <dt className="text-xs text-cp-muted">{periodLabel}</dt>
          <dd className="m-0 truncate text-lg font-medium tabular-nums text-cp-text" data-testid="category-total">
            {formatMoney(total, currency, { whole: true })}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-cp-muted">Usual month</dt>
          <dd className="m-0 truncate text-lg font-medium tabular-nums text-cp-text" data-testid="category-average">
            {average === null ? '–' : formatMoney(average, currency, { whole: true })}
          </dd>
          {monthly && (
            <dd className="m-0 text-xs text-cp-muted">
              {monthly.averagedMonths > 0
                ? `average of ${monthly.averagedMonths} full ${monthly.averagedMonths === 1 ? 'month' : 'months'}`
                : 'no full month on record yet'}
            </dd>
          )}
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-cp-muted">Share of spending</dt>
          <dd className="m-0 truncate text-lg font-medium tabular-nums text-cp-text">{share === null ? '–' : `${share}%`}</dd>
        </div>
      </dl>

      {monthly && totals && peak > 0 ? (
        <div data-testid="category-months">
          <div className="relative">
            {average !== null && average > 0 && (
              <div
                aria-hidden="true"
                data-testid="category-average-line"
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-cp-muted"
                style={{ bottom: `${(average / peak) * 100}%` }}
              />
            )}
            <ol className="m-0 flex h-24 list-none items-end gap-1 p-0 sm:gap-1.5" aria-label={`${label} by month`}>
              {monthly.months.map((month, index) => {
                const value = totals[index] ?? 0;
                const current = index === monthly.months.length - 1;
                return (
                  <li
                    key={month}
                    className="flex h-full min-w-0 flex-1 items-end"
                    title={`${monthName(month, true)}: ${formatMoney(value, currency, { whole: true })}${current ? ' so far' : ''}`}
                  >
                    <span className="sr-only">
                      {monthName(month, true)}: {formatMoney(value, currency, { whole: true })}
                      {current ? ' so far' : ''}
                    </span>
                    <span
                      aria-hidden="true"
                      data-chart-mark
                      className="block w-full rounded-t-sm"
                      style={{
                        height: value > 0 ? `${Math.max(2, (value / peak) * 100)}%` : 1,
                        background: value > 0 ? color : 'var(--cp-border)',
                        opacity: current ? 0.55 : 1,
                      }}
                    />
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="mt-1 flex gap-1 text-[11px] text-cp-muted sm:gap-1.5" aria-hidden="true">
            {monthly.months.map((month) => (
              <span key={month} className="min-w-0 flex-1 truncate text-center">
                {monthName(month)}
              </span>
            ))}
          </div>
          <p className="m-0 mt-1.5 text-xs text-cp-muted">
            A bar per month; the lighter one is this month so far.
            {average !== null && average > 0 ? ' The dashed line is the usual month.' : ''}
          </p>
        </div>
      ) : null}

      {inside.length > 0 ? (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5" role="group" aria-label={`Inside ${label}`}>
          <span className="mr-1 text-xs font-medium text-cp-muted">Inside {label}</span>
          {chips.map((row) => {
            const on = merchantKey === row.merchantKey;
            return (
              <button
                key={row.merchantKey}
                type="button"
                aria-pressed={on}
                onClick={() => onMerchant(on ? null : row.merchantKey, displayMerchant(row.merchant))}
                className={`inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium md:min-h-8 ${
                  on
                    ? 'border-cp-accent bg-cp-accent-soft text-cp-accent'
                    : 'border-cp-border bg-cp-card text-cp-text hover:border-cp-border-strong'
                }`}
              >
                <span className="truncate">{displayMerchant(row.merchant)}</span>
                <span className="shrink-0 font-normal tabular-nums text-cp-muted">{formatMoney(row.total, currency, { whole: true })}</span>
              </button>
            );
          })}
          {inside.length > INSIDE_CHIPS && (moreInside > 0 || allInside) ? (
            <button
              type="button"
              aria-expanded={allInside}
              onClick={() => setAllInside((open) => !open)}
              className="inline-flex min-h-10 items-center rounded-full border border-dashed border-cp-border-strong bg-transparent px-3 text-[13px] font-medium text-cp-accent hover:bg-cp-canvas md:min-h-8"
            >
              {allInside ? 'Show fewer' : `+${moreInside} more`}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
