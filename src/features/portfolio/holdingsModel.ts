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
import { describeAccountType, formatBrokerLabel, formatCurrencyCode, humanizeLabel } from '@/utils/labels';
import { holdingHeadline, holdingName, holdingPlace } from '@/lib/portfolio/holdingLabels';
import {
  concentrationOf,
  DOWN_THRESHOLD_PERCENT,
  gainTotals,
  isDownMoreThan,
  securityKey,
  type Lot,
} from '@/lib/portfolio/portfolioStats';

/**
 * Compare names without regard to case, spacing or the separators of a machine
 * key: "mutual_fund", "Mutual Fund" and "mutual-fund" are the same thing.
 */
export function normKey(value: string | null | undefined): string {
  return String(value ?? '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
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
  /** The API's id of the holding (edit, delete). Can be an internal code: show `title`. */
  symbol: string;
  /** The headline: the ticker, or a fund's name when the symbol is an internal code. */
  title: string;
  /** The full company or scheme name when it says more than the headline. */
  subtitle: string | null;
  /** Company or scheme name, or the headline when there is none (logo initial, search). */
  name: string;
  currency: string;
  /** In the holding's own currency. */
  value: number;
  /** False: the API does not know what was paid. Cost, gain and gain percent are then null, never 0. */
  costKnown: boolean;
  cost: number | null;
  gain: number | null;
  /** In the display currency. */
  valueBase: number;
  costBase: number | null;
  gainBase: number | null;
  /** Percent over cost, from the holding's own currency. Null: cost unknown or not positive. */
  gainPercent: number | null;
  /** Key of the holding's price line. Null: it has no daily price history. */
  priceKey: string | null;
  /** Kind of account ("TFSA", "Added by hand"). Null: the API sent no account type field (older servers). */
  accountType: { key: string; label: string } | null;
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

/**
 * Where a holding sits. With no institution and no broker on record the label
 * comes from the account type (`holdingPlace`): "Added by hand" only for a
 * holding the user typed in, "Other accounts" when nothing is known.
 */
export function accountOf(holding: Holding): HoldingAccount {
  const institution = holdingPlace(holding);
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
    const { currentValue, totalCost, gainLoss, gainLossPercent, costKnown } = holdingMetrics(holding);
    const toBase = (amount: number) => convertAmount(amount, currency, displayCurrency);
    const account = accountOf(holding);
    const symbol = holding.symbol || '';
    const { title, subtitle } = holdingHeadline(holding);
    const base = `${symbol}|${account.key}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);

    const dayChange = finite(holding.dayChange);
    let dayPercent = finite(holding.dayChangePercent);
    if (dayPercent === null && dayChange !== null) {
      const before = currentValue - dayChange;
      dayPercent = before > 0 ? (dayChange / before) * 100 : null;
    }
    // Labels, never raw keys: "information_technology" reads "Information Technology".
    const sector = humanizeLabel(holding.sector) || null;
    const type = humanizeLabel(holding.assetType) || null;
    const accountType = holding.accountType === undefined ? null : describeAccountType(holding.accountType);

    return {
      id: n === 0 ? base : `${base}|${n}`,
      holding,
      symbol,
      title: title || symbol,
      subtitle,
      name: holdingName(holding) || title || symbol,
      currency,
      value: currentValue,
      costKnown,
      cost: totalCost,
      gain: gainLoss,
      valueBase: toBase(currentValue),
      costBase: totalCost === null ? null : toBase(totalCost),
      gainBase: gainLoss === null ? null : toBase(gainLoss),
      gainPercent: gainLossPercent,
      priceKey: holding.priceKey?.trim() || null,
      accountType: accountType ? { key: accountType.key, label: accountType.label } : null,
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
  accountTypes: Facet[];
  /** At least one holding carries a sector / an asset type / an account type / a day change. */
  hasSectors: boolean;
  hasTypes: boolean;
  hasAccountTypes: boolean;
  hasDayChange: boolean;
}

/** The account type bucket of a row; rows without the field share "Other accounts". */
function accountTypeIdentity(row: HoldingRow): { key: string; label: string } {
  return row.accountType ?? describeAccountType(null);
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
  const hasAccountTypes = rows.some((row) => row.accountType !== null);
  return {
    accounts: facetBy(rows, (row) => ({ key: row.account.key, label: row.account.label })),
    sectors: hasSectors
      ? facetBy(rows, (row) => ({ key: row.sectorKey, label: row.sector ?? UNCLASSIFIED_LABEL }))
      : [],
    types: hasTypes
      ? facetBy(rows, (row) => ({ key: row.typeKey, label: row.type ?? UNCLASSIFIED_LABEL }))
      : [],
    currencies: facetBy(rows, (row) => ({ key: row.currency, label: row.currency })),
    accountTypes: hasAccountTypes ? facetBy(rows, accountTypeIdentity) : [],
    hasSectors,
    hasTypes,
    hasAccountTypes,
    hasDayChange: rows.some((row) => row.dayPercent !== null),
  };
}

/* ------------------------------------------------------------- quick looks */

export const QUICK_LOOK_IDS = ['down10', 'over5', 'multi', 'nosector', 'uptoday'] as const;
export type QuickLookId = (typeof QUICK_LOOK_IDS)[number];

// Shared with the Overview (`@/lib/portfolio/portfolioStats`), so both pages count the same holdings.
export { DOWN_THRESHOLD_PERCENT };

/** A row as a lot for the shared portfolio numbers. A row whose cost is unknown has no gain. */
export function rowLot(row: HoldingRow): Lot {
  return {
    symbol: row.symbol,
    currency: row.currency,
    value: row.valueBase,
    cost: row.costKnown ? row.costBase : null,
    gain: row.costKnown ? row.gainBase : null,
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

export const QUICK_LOOK_LABELS: Record<QuickLookId, string> = {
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

/**
 * Everything the search box looks in: the headline, the API's own symbol, the
 * name, and where the holding sits (institution, account, broker, account type).
 */
export function searchText(row: HoldingRow): string {
  return [
    row.title,
    row.symbol,
    row.name,
    row.subtitle,
    row.account.label,
    row.account.institution,
    row.account.accountName,
    row.holding.institutionName,
    row.holding.broker,
    formatBrokerLabel(row.holding.broker),
    row.accountType?.label,
  ]
    .map((part) => normKey(part))
    .filter(Boolean)
    .join(' | ');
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
    if (q && !searchText(row).includes(q)) return false;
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

/** Null: the row has no value for the column (unknown cost, no day change). Such rows sort last. */
const SORT_VALUE: Record<SortColumn, (row: HoldingRow) => number | string | null> = {
  value: (row) => row.valueBase,
  gain: (row) => row.gainBase,
  gainPercent: (row) => row.gainPercent,
  today: (row) => row.dayPercent,
  symbol: (row) => row.title.toLowerCase(),
  shares: (row) => row.holding.shares || 0,
  price: (row) => row.holding.currentPrice ?? null,
  avgCost: (row) => (row.costKnown ? (row.holding.averagePurchasePrice ?? null) : null),
};

/**
 * Sorted copy. A row with nothing to sort on (gain of a holding whose cost is
 * unknown, today's move when the API sent none) goes last in BOTH directions:
 * "unknown" is neither the best nor the worst.
 */
export function sortRows(rows: readonly HoldingRow[], sort: HoldingsSort): HoldingRow[] {
  const get = SORT_VALUE[sort.column];
  const sign = sort.direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = get(a);
    const y = get(b);
    let order = 0;
    if (x === null || y === null) {
      if (x !== y) return x === null ? 1 : -1;
    } else if (typeof x === 'string' || typeof y === 'string') {
      order = String(x).localeCompare(String(y)) * sign;
    } else {
      order = (x - y) * sign;
    }
    // Ties: larger position first, then name, so the order never jumps.
    return order || b.valueBase - a.valueBase || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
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

export const GROUP_BYS = ['account', 'accountType', 'sector', 'type', 'currency', 'none'] as const;
export type GroupBy = (typeof GROUP_BYS)[number];

export interface Totals {
  count: number;
  valueBase: number;
  /** Cost and gain over the holdings whose cost is known. */
  costBase: number;
  gainBase: number;
  /** Percent over cost. Null: no holding here has a known, positive cost. */
  gainPercent: number | null;
  /** Holdings left out of the gain because their cost is unknown. */
  costUnknown: number;
  /** Percent of all holdings. */
  share: number;
  /** Null: none of these holdings has a day change. */
  dayChangeBase: number | null;
  dayPercent: number | null;
}

export function totalsOf(rows: readonly HoldingRow[]): Totals {
  let valueBase = 0;
  let share = 0;
  let day = 0;
  let dayCovered = 0;
  let hasDay = false;
  for (const row of rows) {
    valueBase += row.valueBase;
    share += row.share;
    if (row.dayChangeBase !== null) {
      hasDay = true;
      day += row.dayChangeBase;
      dayCovered += row.valueBase;
    }
  }
  const before = dayCovered - day;
  // The shared rule: unknown cost is in neither side of the gain.
  const gain = gainTotals(rows.map(rowLot));
  return {
    count: rows.length,
    valueBase,
    costBase: gain.cost,
    gainBase: gain.gain,
    gainPercent: gain.percent,
    costUnknown: gain.unknown,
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
  /** Set for account groups: when a holding in the account was last written (ISO), if the API says. */
  updatedAt: string | null;
  /**
   * Set when only part of the group is on the current page: which of its rows
   * `rows` holds, counted from 1. The totals are always of the whole group.
   */
  shown?: { from: number; to: number };
}

function groupIdentity(row: HoldingRow, groupBy: GroupBy): { key: string; label: string } {
  switch (groupBy) {
    case 'account':
      return { key: row.account.key, label: row.account.label };
    case 'accountType':
      return accountTypeIdentity(row);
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

/** The newest `lastUpdated` among the rows, or null when the API sent none. */
function newestUpdate(rows: readonly HoldingRow[]): string | null {
  let newest: string | null = null;
  let newestAt = -Infinity;
  for (const row of rows) {
    const iso = row.holding.lastUpdated;
    const at = typeof iso === 'string' ? Date.parse(iso) : NaN;
    if (Number.isFinite(at) && at > newestAt) {
      newestAt = at;
      newest = iso as string;
    }
  }
  return newest;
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
      updatedAt: groupBy === 'account' ? newestUpdate(group.rows) : null,
      ...totalsOf(group.rows),
    }))
    .sort((a, b) => b.valueBase - a.valueBase || a.label.localeCompare(b.label));
}

/** A grouping the data cannot support falls back to accounts. */
export function resolveGroupBy(groupBy: GroupBy, facets: HoldingsFacets): GroupBy {
  if (groupBy === 'sector' && !facets.hasSectors) return 'account';
  if (groupBy === 'type' && !facets.hasTypes) return 'account';
  if (groupBy === 'accountType' && !facets.hasAccountTypes) return 'account';
  return groupBy;
}

/* ------------------------------------------------------------------- pages */

/**
 * The groups of one page of a long list. The list is paged as ONE list, group
 * after group in the order the groups are shown, so "page 2" means the next
 * rows whatever the grouping. A group that is only partly on the page keeps
 * its header and whole-group totals, and says which of its rows are shown.
 *
 * `from` and `to` are row positions in that flat list, counted from 1.
 */
export function pageOfGroups(groups: readonly HoldingGroup[], from: number, to: number): HoldingGroup[] {
  const page: HoldingGroup[] = [];
  let offset = 0;
  for (const group of groups) {
    const first = Math.max(from, offset + 1);
    const last = Math.min(to, offset + group.rows.length);
    if (first <= last) {
      const rows = group.rows.slice(first - offset - 1, last - offset);
      const whole = rows.length === group.rows.length;
      page.push(whole ? group : { ...group, rows, shown: { from: first - offset, to: last - offset } });
    }
    offset += group.rows.length;
    if (offset >= to) break;
  }
  return page;
}

/** How many rows the groups hold in all. */
export function groupedRowCount(groups: readonly HoldingGroup[]): number {
  return groups.reduce((sum, group) => sum + group.rows.length, 0);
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
  biggest: { symbol: string; title: string; share: number } | null;
  /** Share of all holdings held by the `topCount` largest securities among the rows. */
  topFiveShare: number;
  /** How many securities `topFiveShare` adds up (5, or fewer when there are fewer). */
  topCount: number;
}

/** The headline of a security among the rows (its symbol when no row carries one). */
export function titleOf(rows: readonly HoldingRow[], symbol: string, currency?: string): string {
  const key = currency === undefined ? null : securityKey(symbol, currency);
  const match = rows.find((row) =>
    key === null ? normKey(row.symbol) === normKey(symbol) : securityKey(row.symbol, row.currency) === key,
  );
  return match?.title || symbol;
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
      ? {
          symbol: concentration.largest.symbol,
          title: titleOf(rows, concentration.largest.symbol, concentration.largest.currency),
          share: concentration.largest.share,
        }
      : null,
    topFiveShare: concentration.topShare,
    topCount: concentration.topCount,
  };
}
