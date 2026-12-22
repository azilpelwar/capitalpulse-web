/**
 * Pieces the purchase rows (`RecentTransactions`) take from the page around
 * them. Each one reads a context and does nothing without it, so the row list
 * renders as before anywhere else.
 */
import { CategoryIcon } from '@/design/EntityIcon';
import { Logo } from '@/design/Logo';
import { useCategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { formatMoney } from '@/features/spending/format';
import { usePurchaseListContext } from '@/features/spending/purchaseListContext';
import { formatDayHeading } from '@/features/spending/spendingView';

/** Category marker in the page's data colour for that category. */
export function TxCategoryIcon({ category, className = '' }: { category: string; className?: string }) {
  const visuals = useCategoryVisuals();
  if (!visuals) return null;
  return <CategoryIcon name={visuals.label(category)} slot={visuals.slot(category)} size="lg" className={className} />;
}

/** Day heading above the first purchase of each day: "Today · 3 purchases · $126.12". */
export function TxDayHeading({ date, previousDate }: { date: string; previousDate: string | undefined }) {
  const list = usePurchaseListContext();
  if (!list || date === previousDate) return null;
  const day = list.dayTotals.get(date);
  return (
    <div className="flex w-full items-baseline justify-between gap-3 pb-1 pt-1 text-xs text-cp-muted" data-testid="day-heading">
      <span className="font-medium text-cp-text">{formatDayHeading(date)}</span>
      {day ? (
        <span className="tabular-nums">
          {day.count} {day.count === 1 ? 'purchase' : 'purchases'} · {formatMoney(day.total, list.currency)}
        </span>
      ) : null}
    </div>
  );
}

/**
 * The card or account a purchase was made on, with its bank's logo (or the
 * initial). Outside the page's list frame it is the plain label, as before.
 */
export function TxCardLabel({ label }: { label: string }) {
  const list = usePurchaseListContext();
  if (!list?.institutionLogo) return <>{label}</>;
  return (
    // Inline, so a long label wraps on a phone instead of losing its last digits.
    <span data-testid="purchase-card">
      <Logo src={list.institutionLogo(label)} name={label} size="xs" className="mr-1.5 align-middle" />
      <span className="align-middle">{label}</span>
    </span>
  );
}

/** Empty text of the row list; the page's list frame supplies its own. */
export function PurchasesEmptyText() {
  const list = usePurchaseListContext();
  return <>{list?.emptyText ?? 'No recent card purchases.'}</>;
}
