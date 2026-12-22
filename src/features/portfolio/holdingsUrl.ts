/**
 * Holdings page state in the URL, so other pages can deep-link:
 *
 *   /portfolio?sector=Technology&account=Maple%20Brokerage&currency=USD&type=ETF&q=bank
 *   also: look= (quick look), group=, view=, sort=<column>-<asc|desc>
 *
 * Values are kept as written; whether they match anything is decided against
 * the data (`resolveFilters`), so an unknown value is simply ignored.
 * Parameters this page does not own (`add`, `scenario`, ...) are left alone.
 */
import {
  DEFAULT_SORT,
  GROUP_BYS,
  QUICK_LOOK_IDS,
  SORT_COLUMNS,
  type GroupBy,
  type HoldingsFilters,
  type HoldingsSort,
  type QuickLookId,
  type SortColumn,
} from '@/features/portfolio/holdingsModel';

export const HOLDINGS_VIEWS = ['table', 'tiles', 'map'] as const;
export type HoldingsView = (typeof HOLDINGS_VIEWS)[number];

export const DEFAULT_GROUP_BY: GroupBy = 'account';
export const DEFAULT_VIEW: HoldingsView = 'table';

export interface HoldingsUrlState {
  filters: HoldingsFilters;
  groupBy: GroupBy;
  view: HoldingsView;
  sort: HoldingsSort;
}

const OWN_KEYS = ['q', 'account', 'sector', 'type', 'currency', 'look', 'group', 'view', 'sort'] as const;

function oneOf<T extends string>(list: readonly T[], value: string | null): T | null {
  const key = (value ?? '').trim().toLowerCase();
  return list.find((item) => item.toLowerCase() === key) ?? null;
}

function text(params: URLSearchParams, key: string): string | null {
  const value = params.get(key)?.trim();
  return value ? value : null;
}

export function parseSort(value: string | null): HoldingsSort {
  const match = /^(.+)-(asc|desc)$/i.exec((value ?? '').trim());
  const column = match ? oneOf<SortColumn>(SORT_COLUMNS, match[1] ?? null) : null;
  if (!match || !column) return DEFAULT_SORT;
  return { column, direction: match[2]?.toLowerCase() === 'asc' ? 'asc' : 'desc' };
}

export function readHoldingsUrl(params: URLSearchParams): HoldingsUrlState {
  return {
    filters: {
      q: params.get('q') ?? '',
      account: text(params, 'account'),
      sector: text(params, 'sector'),
      type: text(params, 'type'),
      currency: text(params, 'currency'),
      look: oneOf<QuickLookId>(QUICK_LOOK_IDS, params.get('look')),
    },
    groupBy: oneOf<GroupBy>(GROUP_BYS, params.get('group')) ?? DEFAULT_GROUP_BY,
    view: oneOf<HoldingsView>(HOLDINGS_VIEWS, params.get('view')) ?? DEFAULT_VIEW,
    sort: parseSort(params.get('sort')),
  };
}

/** New params with this page's keys rewritten from `state`; defaults are left out. */
export function writeHoldingsUrl(current: URLSearchParams, state: HoldingsUrlState): URLSearchParams {
  const next = new URLSearchParams(current);
  for (const key of OWN_KEYS) next.delete(key);
  const set = (key: string, value: string | null) => {
    if (value !== null && value !== '') next.set(key, value);
  };
  set('q', state.filters.q);
  set('account', state.filters.account);
  set('sector', state.filters.sector);
  set('type', state.filters.type);
  set('currency', state.filters.currency);
  set('look', state.filters.look);
  if (state.groupBy !== DEFAULT_GROUP_BY) next.set('group', state.groupBy);
  if (state.view !== DEFAULT_VIEW) next.set('view', state.view);
  if (state.sort.column !== DEFAULT_SORT.column || state.sort.direction !== DEFAULT_SORT.direction) {
    next.set('sort', `${state.sort.column}-${state.sort.direction}`);
  }
  return next;
}
