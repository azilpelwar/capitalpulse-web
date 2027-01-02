import { useMemo, useState } from 'react';
import { BarChart } from '@/design/charts';
import { dataColorVar } from '@/design/dataColors';
import { CategoryIcon } from '@/design/EntityIcon';
import { Segmented } from '@/design/Segmented';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { displayMerchant, formatMoney } from '@/features/spending/format';
import { defaultTrendUnit, noComparison, percent } from '@/features/spending/overviewMath';
import type { LargestPurchase, SpendingReview } from '@/features/spending/periodContract';
import { SectionCard } from '@/features/spending/SectionCard';
import { bucketDaily, categoryDaily, formatRange, monthTitle, type SpendingView } from '@/features/spending/spendingView';

type By = 'category' | 'merchant' | 'purchase';
const LIMIT = 8;
const STEP = 20;

interface TopSpendingProps {
  view: SpendingView;
  review: SpendingReview | null;
  /** Merchants whose charges repeat: not among the biggest purchases. */
  regularKeys: ReadonlySet<string>;
  visuals: CategoryVisuals;
  onCategory: (category: string) => void;
  onMerchant: (merchantKey: string, label: string) => void;
  onPurchase: (id: string, label: string) => void;
}

interface Row {
  key: string;
  label: string;
  amount: number;
  category: string;
  detail: string;
  change: string;
  open: () => void;
}

/** Categories, merchants or single purchases, largest first. A category opens in place. */
export function TopSpending({ view, review, regularKeys, visuals, onCategory, onMerchant, onPurchase }: TopSpendingProps) {
  const [by, setBy] = useState<By>('category');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [limit, setLimit] = useState(LIMIT);
  const { currency } = view;
  const blocked = view.mode === 'legacy' ? 'history' : noComparison(view, review);

  const change = (total: number, before: number | null): string => {
    if (blocked !== null || before === null) return '';
    if (before === 0) return `nothing in ${view.compareLabel}`;
    const diff = total - before;
    if (Math.abs(diff) < 0.5) return `same as ${view.compareLabel}`;
    return `${formatMoney(Math.abs(diff), currency, { whole: true })} ${diff > 0 ? 'more' : 'less'} than ${view.compareLabel}`;
  };

  const purchases: readonly LargestPurchase[] = useMemo(
    () =>
      (review?.largest ?? (view.transactionsPartial ? [] : [...view.transactions].sort((a, b) => b.amount - a.amount))).filter(
        (tx) => tx.amount > 0 && !regularKeys.has(tx.merchantKey),
      ),
    [review, view, regularKeys],
  );

  const rows: Row[] =
    by === 'category'
      ? view.byCategory
          .filter((c) => c.count > 0)
          .map((c) => ({
            key: c.category,
            label: visuals.label(c.category),
            amount: c.total,
            category: c.category,
            detail: `${percent(Math.max(c.total, 0), view.spend)} of spending`,
            change: change(c.total, c.previousTotal),
            open: () => setOpenKey((key) => (key === c.category ? null : c.category)),
          }))
      : by === 'merchant'
        ? view.byMerchant
            .filter((m) => m.total > 0)
            .map((m) => ({
              key: m.merchantKey,
              label: displayMerchant(m.merchant),
              amount: m.total,
              category: m.category,
              detail: `${m.count} ${m.count === 1 ? 'payment' : 'payments'} · ${visuals.label(m.category)}`,
              change: change(m.total, m.previousTotal),
              open: () => onMerchant(m.merchantKey, m.merchant),
            }))
        : purchases.map((tx) => ({
            key: tx.id,
            label: displayMerchant(tx.merchant),
            amount: tx.amount,
            category: tx.category,
            detail: `${formatRange(tx.date, tx.date)} · ${tx.cardLabel} · ${visuals.label(tx.category)}`,
            change: tx.original ? formatMoney(tx.original.amount, tx.original.currency) : '',
            open: () => onPurchase(tx.id, displayMerchant(tx.merchant)),
          }));
  const note =
    by === 'purchase'
      ? regularKeys.size > 0
        ? 'Single purchases. Rent and other payments that repeat are left out.'
        : 'Single purchases.'
      : by === 'merchant'
        ? 'The shops, bills and people you paid the most.'
        : blocked === 'statements'
          ? 'Not compared, because statements are missing.'
          : blocked === 'rates'
            ? 'Not compared, because some amounts have no exchange rate.'
            : blocked === 'history'
              ? 'Not compared, because your records don’t go back far enough.'
              : `Compared with ${view.compareLabel}.`;
  const shown = rows.slice(0, limit);
  const more = rows.length - shown.length;
  const largest = Math.max(1, ...rows.map((row) => row.amount));

  return (
    <SectionCard title="Top spending" note={note} testId="top-spending">
      <Segmented<By>
        ariaLabel="Show top spending by"
        size="sm"
        value={by}
        onChange={(next) => {
          setBy(next);
          setLimit(LIMIT);
          setOpenKey(null);
        }}
        options={[
          { value: 'category', label: 'Categories' },
          // The older summary has neither.
          ...(view.mode === 'period'
            ? [
                { value: 'merchant' as const, label: 'Merchants' },
                { value: 'purchase' as const, label: 'Biggest purchases' },
              ]
            : []),
        ]}
        className="[&>button]:min-h-10"
      />
      {rows.length === 0 ? <p className="m-0 mt-3 text-sm text-cp-muted">No spending in this period.</p> : null}
      <ul className="m-0 mt-2 list-none p-0" aria-label={by === 'category' ? 'Spending by category' : by === 'merchant' ? 'Spending by merchant' : 'Biggest purchases'}>
        {shown.map((row) => {
          const open = by === 'category' && openKey === row.key;
          return (
            <li key={row.key} data-testid={by === 'category' ? `category-row-${row.key}` : undefined} className="border-b border-cp-border last:border-b-0">
              <button
                type="button"
                {...(by === 'category' ? { 'aria-expanded': open } : { title: 'See the transactions' })}
                onClick={row.open}
                className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left transition-colors hover:bg-cp-canvas"
              >
                <CategoryIcon name={visuals.label(row.category)} icon={visuals.icon(row.category)} slot={visuals.slot(row.category)} size="lg" />
                <span className="block min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3 text-sm font-medium text-cp-text">
                    <span className="min-w-0 truncate">{row.label}</span>
                    <span className="shrink-0 tabular-nums">{formatMoney(row.amount, currency, { whole: by === 'category' })}</span>
                  </span>
                  <span aria-hidden="true" className="my-1.5 block h-2 rounded bg-cp-canvas">
                    <span
                      className="block h-full rounded"
                      style={{ width: `${Math.max(0, (row.amount / largest) * 100)}%`, background: dataColorVar(visuals.slot(row.category)) }}
                    />
                  </span>
                  <span className="flex flex-wrap justify-between gap-x-3 text-xs text-cp-muted">
                    <span className="min-w-0 break-words">{row.detail}</span>
                    {row.change ? <span data-testid={by === 'category' ? 'category-delta' : undefined}>{row.change}</span> : null}
                  </span>
                </span>
              </button>
              {open ? <CategoryOverTime view={view} category={row.key} visuals={visuals} onSee={() => onCategory(row.key)} /> : null}
            </li>
          );
        })}
      </ul>
      {rows.length > LIMIT ? (
        <button
          type="button"
          aria-expanded={more === 0}
          onClick={() => setLimit(more > 0 ? limit + STEP : LIMIT)}
          className="mt-1 inline-flex min-h-10 items-center text-[13px] font-medium text-cp-accent hover:underline"
        >
          {more > 0 ? `Show ${Math.min(more, STEP)} more` : 'Show fewer'}
        </button>
      ) : null}
    </SectionCard>
  );
}

function CategoryOverTime({ view, category, visuals, onSee }: { view: SpendingView; category: string; visuals: CategoryVisuals; onSee: () => void }) {
  const unit = defaultTrendUnit(view.daily.length);
  const count = view.byCategory.find((c) => c.category === category)?.count ?? 0;
  const bars = useMemo(
    () => (view.transactionsPartial ? [] : bucketDaily(categoryDaily(view.daily, view.transactions, category), null, unit)),
    [view, category, unit],
  );
  return (
    <div className="px-1 pb-3">
      {bars.length > 1 ? (
        <BarChart
          ariaLabel={`${visuals.label(category)} by ${unit}`}
          height={96}
          color={dataColorVar(visuals.slot(category))}
          data={bars.map((bar) => ({ ...bar, title: unit === 'month' ? monthTitle(bar.key.slice(0, 7)) : bar.title }))}
          formatValue={(value) => formatMoney(value, view.currency, { whole: true })}
        />
      ) : null}
      <button type="button" onClick={onSee} className="mt-1 inline-flex min-h-10 items-center text-[13px] font-medium text-cp-accent hover:underline">
        {count === 1 ? 'See this transaction' : `See these ${count.toLocaleString()} transactions`}
      </button>
    </div>
  );
}
