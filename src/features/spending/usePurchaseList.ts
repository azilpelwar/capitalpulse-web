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
  /** One card or account (`cardId`), or null for all of them. */
  card?: string | null;
  /** Only purchases the bank has not posted yet. */
  pendingOnly?: boolean;
  /** Only purchases of at least this amount. */
  minAmount?: number | null;
}

export const PURCHASE_PAGE_SIZES = [10, 25, 50] as const;
export const DEFAULT_PURCHASE_PAGE_SIZE = 25;
/** The "larger purchases" chip: purchases of at least this much, in the page's currency. */
export const LARGE_PURCHASE = 100;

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
    if (filters.card != null && tx.cardId !== filters.card) return false;
    if (filters.pendingOnly && !tx.pending) return false;
    if (filters.minAmount != null && tx.amount < filters.minAmount) return false;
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
  card: string | null;
  setCard: (cardId: string | null) => void;
  pendingOnly: boolean;
  setPendingOnly: (on: boolean) => void;
  largeOnly: boolean;
  setLargeOnly: (on: boolean) => void;
  /** Every row that matches. */
  matching: PeriodTransaction[];
  /** How many purchases are pending, before the chips narrow the list. */
  pendingCount: number;
  largeCount: number;
  /**
   * The rows of the current page, in the shape the row list takes. A category
   * the dropdown cannot show (not built in and not in `selectableCategories`)
   * is passed as "other" so the dropdown never shows a wrong selection.
   */
  rows: SpendingTransaction[];
  dayTotals: Map<string, { total: number; count: number }>;
  /** Current page, from 1. */
  page: number;
  pageSize: number;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
}

interface Options {
  transactions: readonly PeriodTransaction[];
  category: string | null;
  focus: PurchaseFocus | null;
  categoryLabel: (category: string) => string;
  /** Custom categories the row dropdown offers (none until the page passes them). */
  selectableCategories?: readonly { key: string }[];
}

/** Search, filters and pages of the purchase list. */
export function usePurchaseList({
  transactions,
  category,
  focus,
  categoryLabel,
  selectableCategories,
}: Options): PurchaseListState {
  const [search, setSearch] = useState('');
  const [card, setCard] = useState<string | null>(null);
  const [pendingOnly, setPendingOnly] = useState(false);
  const [largeOnly, setLargeOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PURCHASE_PAGE_SIZE);
  // Back to the first page whenever what is listed changes.
  const filterKey = `${search}|${category ?? ''}|${focus ? JSON.stringify(focus) : ''}|${card ?? ''}|${pendingOnly}|${largeOnly}|${transactions.length}`;
  const [seenKey, setSeenKey] = useState(filterKey);
  if (seenKey !== filterKey) {
    setSeenKey(filterKey);
    setPage(1);
  }
  // A card that is not in this range any more (the range changed) stops filtering.
  const activeCard = card !== null && transactions.some((tx) => tx.cardId === card) ? card : null;

  const matching = useMemo(
    () =>
      filterPurchases(
        transactions,
        { search, category, focus, card: activeCard, pendingOnly, minAmount: largeOnly ? LARGE_PURCHASE : null },
        categoryLabel,
      ),
    [transactions, search, category, focus, activeCard, pendingOnly, largeOnly, categoryLabel],
  );
  const pendingCount = useMemo(() => transactions.filter((tx) => tx.pending).length, [transactions]);
  const largeCount = useMemo(() => transactions.filter((tx) => tx.amount >= LARGE_PURCHASE).length, [transactions]);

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

  const pageCount = Math.max(1, Math.ceil(matching.length / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);

  const rows = useMemo(() => {
    const selectable = new Set((selectableCategories ?? []).map((c) => c.key));
    return matching.slice((current - 1) * pageSize, current * pageSize).map(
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
  }, [matching, current, pageSize, selectableCategories]);

  return {
    search,
    setSearch,
    card: activeCard,
    setCard,
    pendingOnly,
    setPendingOnly,
    largeOnly,
    setLargeOnly,
    matching,
    pendingCount,
    largeCount,
    rows,
    dayTotals,
    page: current,
    pageSize,
    setPage,
    setPageSize: (size) => {
      setPageSize(size);
      setPage(1);
    },
  };
}
