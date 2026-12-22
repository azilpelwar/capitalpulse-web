import { useMemo, useState } from 'react';
import type { SpendingTransaction } from '@/features/spending/contract';
import { isSpendingCategory } from '@/features/spending/categories';
import type { PeriodTransaction } from '@/features/spending/periodContract';

/** A narrowing set from outside the list: an insight's charges or one merchant. */
export type PurchaseFocus =
  | { kind: 'transactions'; ids: readonly string[]; label: string }
  | { kind: 'merchant'; merchantKey: string; label: string };

export interface PurchaseFilters {
  search: string;
  category: string | null;
  focus: PurchaseFocus | null;
}

const PAGE = 40;

/** Rows that match the search text (merchant, card or category label), the category and the focus. */
export function filterPurchases(
  transactions: readonly PeriodTransaction[],
  filters: PurchaseFilters,
  categoryLabel: (category: string) => string,
): PeriodTransaction[] {
  const text = filters.search.trim().toLowerCase();
  const { focus } = filters;
  const ids = focus?.kind === 'transactions' ? new Set(focus.ids) : null;
  return transactions.filter((tx) => {
    if (filters.category !== null && tx.category !== filters.category) return false;
    if (ids && !ids.has(tx.id)) return false;
    if (focus?.kind === 'merchant' && tx.merchantKey !== focus.merchantKey) return false;
    if (!text) return true;
    return (
      tx.merchant.toLowerCase().includes(text) ||
      tx.cardLabel.toLowerCase().includes(text) ||
      categoryLabel(tx.category).toLowerCase().includes(text)
    );
  });
}

export interface PurchaseListState {
  search: string;
  setSearch: (value: string) => void;
  /** Every row that matches. */
  matching: PeriodTransaction[];
  /**
   * The rows on screen, in the shape the row list takes. A category the
   * dropdown cannot show (not built in and not in `selectableCategories`)
   * is passed as "other" so the dropdown never shows a wrong selection.
   */
  rows: SpendingTransaction[];
  dayTotals: Map<string, { total: number; count: number }>;
  hasMore: boolean;
  showMore: () => void;
}

interface Options {
  transactions: readonly PeriodTransaction[];
  category: string | null;
  focus: PurchaseFocus | null;
  categoryLabel: (category: string) => string;
  /** Custom categories the row dropdown offers (none until the page passes them). */
  selectableCategories?: readonly { key: string }[];
}

/** Search, filters and paging of the purchase list. */
export function usePurchaseList({
  transactions,
  category,
  focus,
  categoryLabel,
  selectableCategories,
}: Options): PurchaseListState {
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE);
  // Back to the first page whenever what is listed changes.
  const filterKey = `${search}|${category ?? ''}|${focus ? JSON.stringify(focus) : ''}|${transactions.length}`;
  const [seenKey, setSeenKey] = useState(filterKey);
  if (seenKey !== filterKey) {
    setSeenKey(filterKey);
    setLimit(PAGE);
  }

  const matching = useMemo(
    () => filterPurchases(transactions, { search, category, focus }, categoryLabel),
    [transactions, search, category, focus, categoryLabel],
  );

  const dayTotals = useMemo(() => {
    const totals = new Map<string, { total: number; count: number }>();
    for (const tx of matching) {
      const day = totals.get(tx.date) ?? { total: 0, count: 0 };
      day.total += tx.amount;
      day.count += 1;
      totals.set(tx.date, day);
    }
    return totals;
  }, [matching]);

  const rows = useMemo(() => {
    const selectable = new Set((selectableCategories ?? []).map((c) => c.key));
    return matching.slice(0, limit).map(
      (tx): SpendingTransaction => ({
        id: tx.id,
        date: tx.date,
        merchant: tx.merchant,
        amount: tx.amount,
        category: (isSpendingCategory(tx.category) || selectable.has(tx.category)
          ? tx.category
          : 'other') as SpendingTransaction['category'],
        cardLabel: tx.cardLabel,
        pending: tx.pending,
        source: tx.source,
      }),
    );
  }, [matching, limit, selectableCategories]);

  return {
    search,
    setSearch,
    matching,
    rows,
    dayTotals,
    hasMore: matching.length > limit,
    showMore: () => setLimit((n) => n + PAGE),
  };
}
