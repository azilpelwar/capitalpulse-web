import type { DateRange, PeriodSelection } from '@/features/spending/periodContract';
import { DEFAULT_SELECTION, isIsoDay } from '@/features/spending/spendingView';
import { TRANSACTION_TYPES, type TransactionQuery, type TransactionType } from '@/features/spending/transactionContract';

export const PAGE_SIZE = 50;
/** The largest page the API gives. */
export const EXPORT_PAGE_SIZE = 5000;

export interface TransactionFilters {
  q: string;
  type: TransactionType;
  category: string | null;
  merchant: { key: string; label: string } | null;
  /** Just these transactions (an insight points at them). */
  only: { ids: readonly string[]; label: string } | null;
  /** Every date instead of the period on screen. */
  allDates: boolean;
  page: number;
}

export const NO_FILTERS: TransactionFilters = {
  q: '',
  type: 'all',
  category: null,
  merchant: null,
  only: null,
  allDates: false,
  page: 1,
};

/** A change, back on page 1 unless the page is what changed. */
export function applyFilters(current: TransactionFilters, change: Partial<TransactionFilters>): TransactionFilters {
  return { ...current, page: 1, ...change };
}

export function toQuery(
  filters: TransactionFilters,
  period: Pick<DateRange, 'from' | 'to'> | null,
  exclude: readonly string[],
): TransactionQuery {
  return {
    ...(filters.allDates || !period ? {} : { from: period.from, to: period.to }),
    q: filters.q.trim() || undefined,
    type: filters.type,
    category: filters.category ?? undefined,
    exclude,
    merchant: filters.merchant?.key,
    ids: filters.only?.ids,
    page: filters.page,
    pageSize: PAGE_SIZE,
  };
}

/** What a link asks for: `?tab=transactions&from=&to=&type=&category=&merchant=`. Anything unreadable is ignored. */
export function fromAddress(params: URLSearchParams): { onList: boolean; selection: PeriodSelection; filters: TransactionFilters } {
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const type = TRANSACTION_TYPES.find((t) => t === params.get('type'));
  const merchant = params.get('merchant');
  return {
    onList: params.get('tab') === 'transactions',
    selection: isIsoDay(from) && isIsoDay(to) && from <= to ? { preset: 'custom', from, to } : DEFAULT_SELECTION,
    filters: {
      ...NO_FILTERS,
      type: type ?? 'all',
      category: params.get('category') || null,
      merchant: merchant ? { key: merchant, label: merchant } : null,
    },
  };
}
