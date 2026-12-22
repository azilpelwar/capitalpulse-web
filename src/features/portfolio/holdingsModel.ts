/**
 * Holdings page model: pure functions that turn the API's holdings into rows
 * in one display currency, then filter, sort, group and summarise them.
 *
 * Nothing here knows a specific bank, sector or security. Accounts, sectors,
 * asset types and currencies are whatever the data carries; a dimension the
 * data does not carry (no holding has a sector, say) is reported as missing so
 * the page can leave its controls out.
 */
import type { ConvertAmount } from '@/types/currency';
import type { Holding } from '@/types/portfolio';
import { holdingMetrics } from '@/features/portfolio/holdingMetrics';
import { formatBrokerLabel, formatCurrencyCode } from '@/utils/labels';
import {
  concentrationOf,
  DOWN_THRESHOLD_PERCENT,
  isDownMoreThan,
  type Lot,
} from '@/lib/portfolio/portfolioStats';

/** Compare names without regard to case or spacing. */
export function normKey(value: string | null | undefined): string {
  return String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** "ETFs", "etf" and "ETF" are the same asset type. */
export function typeKey(value: string | null | undefined): string {
  const key = normKey(value);
  return key.length > 3 && key.endsWith('s') ? key.slice(0, -1) : key;
}

/** Key of the bucket for holdings that have no sector / no asset type. */
export const UNCLASSIFIED_KEY = 'unclassified';
export const UNCLASSIFIED_LABEL = 'Unclassified';

export interface HoldingAccount {
  key: string;
  /** "Institution · Account" or just the institution. */
  label: string;
  institution: string;
  accountName: string | null;
}

export interface HoldingRow {
  /** Unique within one list (the same symbol can sit in two accounts). */
  id: string;
  holding: Holding;
  symbol: string;
  name: string;
  currency: string;
  /** In the holding's own currency. */
  value: number;
  cost: number;
  gain: number;
  /** In the display currency. */
  valueBase: number;
  costBase: number;
  gainBase: number;
  /** Percent over cost, from the holding's own currency. */
  gainPercent: number;
  /** Null: the API sent no day change for this holding. */
  dayChangeBase: number | null;
  dayPercent: number | null;
  /** Percent of all holdings (not only the ones shown). */
  share: number;
  account: HoldingAccount;
  sector: string | null;
  sectorKey: string;
  type: string | null;
  typeKey: string;
}

function finite(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function accountOf(holding: Holding): HoldingAccount {
  const institution =
    holding.institutionName?.trim() || formatBrokerLabel(holding.broker) || 'Manual';
  const accountName = holding.accountName?.trim() || null;
  const label = accountName ? `${institution} · ${accountName}` : institution;
  return { key: normKey(label), label, institution, accountName };
}

/** Rows in the display currency, largest first is NOT applied here (see sortRows). */
export function buildRows(
  holdings: readonly Holding[] | null | undefined,
  displayCurrency: string,
  convertAmount: ConvertAmount,
): HoldingRow[] {
  const list = holdings ?? [];
  const seen = new Map<string, number>();
  const rows = list.map((holding): HoldingRow => {
    const currency = formatCurrencyCode(holding.currency) || 'USD';
    const { currentValue, totalCost, gainLoss, gainLossPercent } = holdingMetrics(holding);
    const toBase = (amount: number) => convertAmount(amount, currency, displayCurrency);
    const account = accountOf(holding);
    const symbol = holding.symbol || '';
    const base = `${symbol}|${account.key}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);

    const dayChange = finite(holding.dayChange);
    let dayPercent = finite(holding.dayChangePercent);
    if (dayPercent === null && dayChange !== null) {
      const before = currentValue - dayChange;
      dayPercent = before > 0 ? (dayChange / before) * 100 : null;
    }
    const sector = holding.sector?.trim() || null;
    const type = holding.assetType?.trim() || null;

    return {
      id: n === 0 ? base : `${base}|${n}`,
      holding,
      symbol,
      name: holding.companyName || holding.name || symbol,
      currency,
      value: currentValue,
      cost: totalCost,
      gain: gainLoss,
      valueBase: toBase(currentValue),
      costBase: toBase(totalCost),
      gainBase: toBase(gainLoss),
      gainPercent: gainLossPercent,
      dayChangeBase: dayChange === null ? null : toBase(dayChange),
      dayPercent,
      share: 0,
      account,
      sector,
      sectorKey: sector ? normKey(sector) : UNCLASSIFIED_KEY,
      type,
      typeKey: type ? typeKey(type) : UNCLASSIFIED_KEY,
    };
  });
  const total = rows.reduce((sum, row) => sum + row.valueBase, 0);
  for (const row of rows) row.share = total > 0 ? (row.valueBase / total) * 100 : 0;
  return rows;
}

/* ------------------------------------------------------------------ facets */

export interface Facet {
  key: string;
  label: string;
  count: number;
  valueBase: number;
}

export interface HoldingsFacets {
  accounts: Facet[];
  sectors: Facet[];
  types: Facet[];
  currencies: Facet[];
  /** At least one holding carries a sector / an asset type / a day change. */
  hasSectors: boolean;
  hasTypes: boolean;
  hasDayChange: boolean;
}

function facetBy(rows: readonly HoldingRow[], pick: (row: HoldingRow) => { key: string; label: string }): Facet[] {
  const map = new Map<string, Facet>();
  for (const row of rows) {
    const { key, label } = pick(row);
    const facet = map.get(key);
    if (facet) {
      facet.count += 1;
      facet.valueBase += row.valueBase;
    } else {
      map.set(key, { key, label, count: 1, valueBase: row.valueBase });
    }
  }
  return [...map.values()].sort((a, b) => b.valueBase - a.valueBase || a.label.localeCompare(b.label));
}

/** Build from the FULL list so colours and chips stay put while filtering. */
export function buildFacets(rows: readonly HoldingRow[]): HoldingsFacets {
  const hasSectors = rows.some((row) => row.sector !== null);
  const hasTypes = rows.some((row) => row.type !== null);
  return {
    accounts: facetBy(rows, (row) => ({ key: row.account.key, label: row.account.label })),
    sectors: hasSectors
      ? facetBy(rows, (row) => ({ key: row.sectorKey, label: row.sector ?? UNCLASSIFIED_LABEL }))
      : [],
    types: hasTypes
      ? facetBy(rows, (row) => ({ key: row.typeKey, label: row.type ?? UNCLASSIFIED_LABEL }))
      : [],
    currencies: facetBy(rows, (row) => ({ key: row.currency, label: row.currency })),
    hasSectors,
    hasTypes,
    hasDayChange: rows.some((row) => row.dayPercent !== null),
  };
}

/* ------------------------------------------------------------- quick looks */

export const QUICK_LOOK_IDS = ['down10', 'over5', 'multi', 'nosector', 'uptoday'] as const;
export type QuickLookId = (typeof QUICK_LOOK_IDS)[number];

// Shared with the Overview (`@/lib/portfolio/portfolioStats`), so both pages count the same holdings.
export { DOWN_THRESHOLD_PERCENT };

/** A row as a lot for the shared portfolio numbers. Cost the API marks unknown has no gain. */
export function rowLot(row: HoldingRow): Lot {
  const known = row.holding.costKnown !== false;
  return {
    symbol: row.symbol,
    currency: row.currency,
    value: row.valueBase,
    cost: known ? row.costBase : null,
    gain: known ? row.gainBase : null,
  };
}
export const LARGE_SHARE_PERCENT = 5;

export interface QuickLook {
  id: QuickLookId;
  label: string;
  count: number;
}

function multiAccountSymbols(rows: readonly HoldingRow[]): Set<string> {
  const accounts = new Map<string, Set<string>>();
  for (const row of rows) {
    const key = normKey(row.symbol);
    if (!key) continue;
    accounts.set(key, (accounts.get(key) ?? new Set()).add(row.account.key));
  }
  return new Set([...accounts].filter(([, set]) => set.size > 1).map(([key]) => key));
}

function quickLookTest(id: QuickLookId, all: readonly HoldingRow[], facets: HoldingsFacets) {
  switch (id) {
    case 'down10':
      return (row: HoldingRow) => isDownMoreThan(rowLot(row));
    case 'over5':
      return (row: HoldingRow) => row.share >= LARGE_SHARE_PERCENT;
    case 'multi': {
      const symbols = multiAccountSymbols(all);
      return (row: HoldingRow) => symbols.has(normKey(row.symbol));
    }
    case 'nosector':
      return (row: HoldingRow) => facets.hasSectors && row.sector === null;
    case 'uptoday':
      return (row: HoldingRow) => (row.dayPercent ?? 0) > 0;
  }
}

const QUICK_LOOK_LABELS: Record<QuickLookId, string> = {
  down10: `Down more than ${DOWN_THRESHOLD_PERCENT}%`,
  over5: `Over ${LARGE_SHARE_PERCENT}% of total`,
  multi: 'Held in 2+ accounts',
  nosector: 'No sector yet',
  uptoday: 'Gained today',
};

/** Quick looks that match at least one holding, with their counts (over all holdings). */
export function buildQuickLooks(all: readonly HoldingRow[], facets: HoldingsFacets): QuickLook[] {
  return QUICK_LOOK_IDS.map((id) => ({
    id,
    label: QUICK_LOOK_LABELS[id],
    count: all.filter(quickLookTest(id, all, facets)).length,
  })).filter((look) => look.count > 0);
}

/* ----------------------------------------------------------------- filters */

export interface HoldingsFilters {
  q: string;
  /** Raw values as given (URL or chip). Null: no filter on that dimension. */
  account: string | null;
  sector: string | null;
  type: string | null;
  currency: string | null;
  look: QuickLookId | null;
}

export const NO_FILTERS: HoldingsFilters = {
  q: '',
  account: null,
  sector: null,
  type: null,
  currency: null,
  look: null,
};

/** An account value matches the account, its institution, its account name or its broker. */
function accountMatches(row: HoldingRow, value: string): boolean {
  const key = normKey(value);
  return (
    key === row.account.key ||
    key === normKey(row.account.institution) ||
    (row.account.accountName !== null && key === normKey(row.account.accountName)) ||
    (Boolean(row.holding.broker) &&
      (key === normKey(row.holding.broker) || key === normKey(formatBrokerLabel(row.holding.broker))))
  );
}

const sectorMatches = (row: HoldingRow, value: string) => normKey(value) === row.sectorKey;
const typeMatches = (row: HoldingRow, value: string) => typeKey(value) === row.typeKey;
const currencyMatches = (row: HoldingRow, value: string) => value.trim().toUpperCase() === row.currency;

/**
 * Drop filter values that match nothing in the data (an old link, a typo, a
 * sector filter when no holding has a sector), so an unknown value never
 * empties the page.
 */
export function resolveFilters(
  filters: HoldingsFilters,
  all: readonly HoldingRow[],
  facets: HoldingsFacets,
): HoldingsFilters {
  const keep = (value: string | null, test: (row: HoldingRow, value: string) => boolean) =>
    value !== null && value.trim() !== '' && all.some((row) => test(row, value)) ? value : null;
  const look =
    filters.look !== null && all.some(quickLookTest(filters.look, all, facets)) ? filters.look : null;
  return {
    q: filters.q,
    account: keep(filters.account, accountMatches),
    sector: facets.hasSectors ? keep(filters.sector, sectorMatches) : null,
    type: facets.hasTypes ? keep(filters.type, typeMatches) : null,
    currency: keep(filters.currency, currencyMatches),
    look,
  };
}

/** Apply already resolved filters. */
export function filterRows(
  all: readonly HoldingRow[],
  filters: HoldingsFilters,
  facets: HoldingsFacets,
): HoldingRow[] {
  const q = normKey(filters.q);
  const lookTest = filters.look ? quickLookTest(filters.look, all, facets) : null;
  return all.filter((row) => {
    if (q && !normKey(row.symbol).includes(q) && !normKey(row.name).includes(q)) return false;
    if (filters.account !== null && !accountMatches(row, filters.account)) return false;
    if (filters.sector !== null && !sectorMatches(row, filters.sector)) return false;
    if (filters.type !== null && !typeMatches(row, filters.type)) return false;
    if (filters.currency !== null && !currencyMatches(row, filters.currency)) return false;
    if (lookTest && !lookTest(row)) return false;
    return true;
  });
}

export function activeFilterCount(filters: HoldingsFilters): number {
  return (
    [filters.account, filters.sector, filters.type, filters.currency, filters.look].filter(
      (value) => value !== null,
    ).length + (filters.q.trim() ? 1 : 0)
  );
}

/** Is this facet the one the filter value selects? */
export function facetSelected(dimension: 'account' | 'sector' | 'type' | 'currency', facetKey: string, value: string | null): boolean {
  if (value === null) return false;
  if (dimension === 'type') return typeKey(value) === facetKey;
  if (dimension === 'currency') return value.trim().toUpperCase() === facetKey;
  return normKey(value) === facetKey;
}

/* -------------------------------------------------------------------- sort */

export const SORT_COLUMNS = ['value', 'gain', 'gainPercent', 'today', 'symbol', 'shares', 'price', 'avgCost'] as const;
export type SortColumn = (typeof SORT_COLUMNS)[number];
export interface HoldingsSort {
  column: SortColumn;
  direction: 'asc' | 'desc';
}
export const DEFAULT_SORT: HoldingsSort = { column: 'value', direction: 'desc' };

const SORT_VALUE: Record<SortColumn, (row: HoldingRow) => number | string> = {
  value: (row) => row.valueBase,
  gain: (row) => row.gainBase,
  gainPercent: (row) => row.gainPercent,
  today: (row) => row.dayPercent ?? Number.NEGATIVE_INFINITY,
  symbol: (row) => row.symbol.toLowerCase(),
  shares: (row) => row.holding.shares || 0,
  price: (row) => row.holding.currentPrice || 0,
  avgCost: (row) => row.holding.averagePurchasePrice || 0,
};

export function sortRows(rows: readonly HoldingRow[], sort: HoldingsSort): HoldingRow[] {
  const get = SORT_VALUE[sort.column];
  const sign = sort.direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = get(a);
    const y = get(b);
    const order = typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y)) : x - y;
    // Ties: larger position first, then symbol, so the order never jumps.
    return order * sign || b.valueBase - a.valueBase || a.symbol.localeCompare(b.symbol);
  });
}

/** Header click: flip the active column, otherwise start from its natural direction. */
export function nextSort(current: HoldingsSort, column: SortColumn): HoldingsSort {
  if (current.column === column) {
    return { column, direction: current.direction === 'asc' ? 'desc' : 'asc' };
  }
  return { column, direction: column === 'symbol' ? 'asc' : 'desc' };
}

/* ------------------------------------------------------------------ groups */

export const GROUP_BYS = ['account', 'sector', 'type', 'currency', 'none'] as const;
export type GroupBy = (typeof GROUP_BYS)[number];

export interface Totals {
  count: number;
  valueBase: number;
  costBase: number;
  gainBase: number;
  /** Percent over cost. */
  gainPercent: number;
  /** Percent of all holdings. */
  share: number;
  /** Null: none of these holdings has a day change. */
  dayChangeBase: number | null;
  dayPercent: number | null;
}

export function totalsOf(rows: readonly HoldingRow[]): Totals {
  let valueBase = 0;
  let costBase = 0;
  let gainBase = 0;
  let share = 0;
  let day = 0;
  let dayCovered = 0;
  let hasDay = false;
  for (const row of rows) {
    valueBase += row.valueBase;
    costBase += row.costBase;
    gainBase += row.gainBase;
    share += row.share;
    if (row.dayChangeBase !== null) {
      hasDay = true;
      day += row.dayChangeBase;
      dayCovered += row.valueBase;
    }
  }
  const before = dayCovered - day;
  return {
    count: rows.length,
    valueBase,
    costBase,
    gainBase,
    gainPercent: costBase > 0 ? (gainBase / costBase) * 100 : 0,
    share,
    dayChangeBase: hasDay ? day : null,
    dayPercent: hasDay && before > 0 ? (day / before) * 100 : null,
  };
}

export interface HoldingGroup extends Totals {
  key: string;
  label: string;
  groupBy: GroupBy;
  rows: HoldingRow[];
  /** Currencies held in the group, largest first. */
  currencies: string[];
  /** Set for account groups: the institution name, for its logo. */
  institution: string | null;
}

function groupIdentity(row: HoldingRow, groupBy: GroupBy): { key: string; label: string } {
  switch (groupBy) {
    case 'account':
      return { key: row.account.key, label: row.account.label };
    case 'sector':
      return { key: row.sectorKey, label: row.sector ?? UNCLASSIFIED_LABEL };
    case 'type':
      return { key: row.typeKey, label: row.type ?? UNCLASSIFIED_LABEL };
    case 'currency':
      return { key: row.currency, label: row.currency };
    case 'none':
      return { key: 'all', label: 'All holdings' };
  }
}

/** Groups largest first; rows keep the order they come in (sort them first). */
export function groupRows(rows: readonly HoldingRow[], groupBy: GroupBy): HoldingGroup[] {
  const map = new Map<string, { label: string; rows: HoldingRow[] }>();
  for (const row of rows) {
    const { key, label } = groupIdentity(row, groupBy);
    const group = map.get(key);
    if (group) group.rows.push(row);
    else map.set(key, { label, rows: [row] });
  }
  return [...map.entries()]
    .map(([key, group]): HoldingGroup => ({
      key,
      label: group.label,
      groupBy,
      rows: group.rows,
      currencies: facetBy(group.rows, (row) => ({ key: row.currency, label: row.currency })).map((f) => f.key),
      institution: groupBy === 'account' ? (group.rows[0]?.account.institution ?? null) : null,
      ...totalsOf(group.rows),
    }))
    .sort((a, b) => b.valueBase - a.valueBase || a.label.localeCompare(b.label));
}

/** A grouping the data cannot support falls back to accounts. */
export function resolveGroupBy(groupBy: GroupBy, facets: HoldingsFacets): GroupBy {
  if (groupBy === 'sector' && !facets.hasSectors) return 'account';
  if (groupBy === 'type' && !facets.hasTypes) return 'account';
  return groupBy;
}

/* ----------------------------------------------------------------- summary */

export interface HoldingsSummaryData extends Totals {
  accounts: number;
  up: number;
  down: number;
  flat: number;
  /**
   * Largest security among the rows (the same symbol in several accounts added
   * up); null when there are none. From the shared portfolio numbers, like the
   * Overview's "Largest holding".
   */
  biggest: { symbol: string; share: number } | null;
  /** Share of all holdings held by the `topCount` largest securities among the rows. */
  topFiveShare: number;
  /** How many securities `topFiveShare` adds up (5, or fewer when there are fewer). */
  topCount: number;
}

export function summarize(rows: readonly HoldingRow[]): HoldingsSummaryData {
  // Shares stay "of all holdings" when the rows are a filtered view.
  const anyRow = rows.find((row) => row.share > 0);
  const total = anyRow ? anyRow.valueBase / (anyRow.share / 100) : undefined;
  const concentration = concentrationOf(rows.map(rowLot), { total });
  const withDay = rows.filter((row) => row.dayPercent !== null);
  return {
    ...totalsOf(rows),
    accounts: new Set(rows.map((row) => row.account.key)).size,
    up: withDay.filter((row) => (row.dayPercent ?? 0) > 0).length,
    down: withDay.filter((row) => (row.dayPercent ?? 0) < 0).length,
    flat: withDay.filter((row) => row.dayPercent === 0).length,
    biggest: concentration.largest
      ? { symbol: concentration.largest.symbol, share: concentration.largest.share }
      : null,
    topFiveShare: concentration.topShare,
    topCount: concentration.topCount,
  };
}
