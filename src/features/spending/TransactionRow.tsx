import { CategoryIcon } from '@/design/EntityIcon';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { COUNTS_AS_LABEL, hasCategory, isCounted, signedAmount } from '@/features/spending/countsAs';
import { displayMerchant, formatMoney } from '@/features/spending/format';
import type { SpendingTransactionItem } from '@/features/spending/transactionContract';

interface TransactionRowProps {
  tx: SpendingTransactionItem;
  visuals: CategoryVisuals;
  selected?: boolean;
  onOpen: () => void;
  /** Shown before the account, where the list has no day headings. */
  day?: string;
}

/** One transaction: name, what it counts as, account, amount. Opens its details. */
export function TransactionRow({ tx, visuals, selected = false, onOpen, day }: TransactionRowProps) {
  const label = hasCategory(tx) ? visuals.label(tx.category) : COUNTS_AS_LABEL[tx.countsAs];
  const detail = [day, tx.countsAs === 'refund' ? `Refund, ${label}` : label, tx.cardLabel, tx.pending ? 'Pending' : null].filter(Boolean).join(' · ');
  const ink = !isCounted(tx) ? 'text-cp-muted' : tx.direction === 'in' ? 'text-cp-gain' : 'text-cp-text';
  return (
    <button
      type="button"
      aria-pressed={selected}
      data-testid="transaction-row"
      onClick={onOpen}
      className={`flex min-h-[56px] w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors ${
        selected ? 'bg-cp-accent-soft' : 'hover:bg-cp-canvas'
      }`}
    >
      <CategoryIcon name={label} slot={hasCategory(tx) ? visuals.slot(tx.category) : 'other'} size="lg" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-cp-text">{displayMerchant(tx.merchant) || 'No description'}</span>
        <span className="block truncate text-xs text-cp-muted">{detail}</span>
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <span className={`block text-sm font-medium ${ink}`}>{signedAmount(tx)}</span>
        {tx.original ? (
          <span className="block text-xs text-cp-muted">{formatMoney(tx.original.amount, tx.original.currency)}</span>
        ) : null}
      </span>
    </button>
  );
}
