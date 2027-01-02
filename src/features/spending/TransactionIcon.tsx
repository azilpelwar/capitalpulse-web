import { CategoryIcon, type EntityIconSize } from '@/design/EntityIcon';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { COUNTS_AS_ICON, COUNTS_AS_LABEL } from '@/features/spending/countsAs';
import type { SpendingTransactionItem } from '@/features/spending/transactionContract';

export function TransactionIcon({ tx, visuals, size = 'lg' }: { tx: Pick<SpendingTransactionItem, 'countsAs' | 'category'>; visuals: CategoryVisuals; size?: EntityIconSize }) {
  if (tx.countsAs !== 'spending' && tx.countsAs !== 'refund') {
    return <CategoryIcon name={COUNTS_AS_LABEL[tx.countsAs]} icon={COUNTS_AS_ICON[tx.countsAs]} size={size} />;
  }
  return <CategoryIcon name={visuals.label(tx.category)} icon={visuals.icon(tx.category)} slot={visuals.slot(tx.category)} size={size} />;
}
