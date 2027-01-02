import type { DateRange, PeriodSelection } from '@/features/spending/periodContract';
import { DEFAULT_SELECTION, isIsoDay, PRESET_LABELS } from '@/features/spending/spendingView';
import { TRANSACTION_TYPES, type SortDirection, type TransactionQuery, type TransactionSort, type TransactionType } from '@/features/spending/transactionContract';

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
  /** A search turned `allDates` on: clearing it turns it off again. */
  widened?: boolean;
  sort: TransactionSort;
  direction: SortDirection;
  page: number;
}

export const NO_FILTERS: TransactionFilters = {
  q: '',
  type: 'all',
  category: null,
  merchant: null,
  only: null,
  allDates: false,
  sort: 'date',
  direction: 'desc',
  page: 1,
};

export const SORT_OPTIONS: readonly { sort: TransactionSort; direction: SortDirection; label: string }[] = [
  { sort: 'date', direction: 'desc', label: 'Newest first' },
  { sort: 'date', direction: 'asc', label: 'Oldest first' },
  { sort: 'amount', direction: 'desc', label: 'Largest amount' },
  { sort: 'amount', direction: 'asc', label: 'Smallest amount' },
  { sort: 'name', direction: 'asc', label: 'Name A to Z' },
  { sort: 'name', direction: 'desc', label: 'Name Z to A' },
  { sort: 'category', direction: 'asc', label: 'Category' },
  { sort: 'account', direction: 'asc', label: 'Account' },
];

/** What decides which transactions are listed, whatever the order or the page. */
export function sameList(a: TransactionFilters, b: TransactionFilters): boolean {
  const key = (f: TransactionFilters) => JSON.stringify({ ...f, page: 0, sort: '', direction: '' });
  return key(a) === key(b);
}

/** Typing in the search box. A search starts over every date: what is looked for is rarely in the month on screen. */
export function searchChange(current: TransactionFilters, q: string): Partial<TransactionFilters> {
  if (current.q === '' && q !== '' && !current.allDates) return { q, allDates: true, widened: true };
  if (q === '' && current.widened) return { q, allDates: false, widened: false };
  return { q };
}

/** No filters, in the same order and over the same dates as before. */
export function clearChange(current: TransactionFilters): TransactionFilters {
  return { ...NO_FILTERS, sort: current.sort, direction: current.direction, allDates: current.allDates && !current.widened, widened: false };
}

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
    // The default order is left out: an older backend knows no other.
    ...(filters.sort === 'date' && filters.direction === 'desc' ? {} : { sort: filters.sort, direction: filters.direction }),
    page: filters.page,
    pageSize: PAGE_SIZE,
  };
}

export type PageTab = 'overview' | 'transactions' | 'recurring';
const TABS: readonly PageTab[] = ['overview', 'transactions', 'recurring'];

export interface PageState {
  tab: PageTab;
  selection: PeriodSelection;
  filters: TransactionFilters;
}

/** What `toAddress` writes. */
const KEYS = ['tab', 'period', 'from', 'to', 'dates', 'type', 'category', 'merchant', 'name', 'q', 'sort'];

/** What a link asks for, like `?tab=transactions&from=&to=&type=&category=&merchant=`. Anything unreadable is ignored. */
export function fromAddress(params: URLSearchParams): PageState {
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const preset = params.get('period') ?? '';
  const merchant = params.get('merchant');
  const order = SORT_OPTIONS.find((o) => `${o.sort}-${o.direction}` === params.get('sort'));
  const q = params.get('q') ?? '';
  const dates = params.get('dates');
  return {
    tab: TABS.find((t) => t === params.get('tab')) ?? 'overview',
    selection:
      isIsoDay(from) && isIsoDay(to) && from <= to
        ? { preset: 'custom', from, to }
        : Object.prototype.hasOwnProperty.call(PRESET_LABELS, preset)
          ? { preset: preset as keyof typeof PRESET_LABELS }
          : DEFAULT_SELECTION,
    filters: {
      ...NO_FILTERS,
      q,
      type: TRANSACTION_TYPES.find((t) => t === params.get('type')) ?? 'all',
      category: params.get('category') || null,
      merchant: merchant ? { key: merchant, label: params.get('name') || merchant } : null,
      allDates: dates === 'all' || dates === 'search',
      ...(dates === 'search' ? { widened: true } : {}),
      ...(order ? { sort: order.sort, direction: order.direction } : {}),
    },
  };
}

/**
 * The address for what is on screen, so a reload or a saved link shows it
 * again. Parameters that aren't ours stay. Transactions an insight points at
 * have no address: a reload shows the list without them.
 */
export function toAddress({ tab, selection, filters }: PageState, current: URLSearchParams): URLSearchParams {
  const params = new URLSearchParams(current);
  for (const key of KEYS) params.delete(key);
  const set = (key: string, value: string | null | undefined) => {
    if (value) params.set(key, value);
  };
  if (tab !== 'overview') set('tab', tab);
  if (selection.preset === 'custom') {
    set('from', selection.from);
    set('to', selection.to);
  } else if (selection.preset !== DEFAULT_SELECTION.preset) set('period', selection.preset);
  if (tab === 'transactions') {
    if (filters.allDates && !filters.only) set('dates', filters.widened ? 'search' : 'all');
    if (filters.type !== 'all') set('type', filters.type);
    set('category', filters.category);
    set('merchant', filters.merchant?.key);
    if (filters.merchant && filters.merchant.label !== filters.merchant.key) set('name', filters.merchant.label);
    set('q', filters.q.trim());
    if (filters.sort !== 'date' || filters.direction !== 'desc') set('sort', `${filters.sort}-${filters.direction}`);
  }
  return params;
}
