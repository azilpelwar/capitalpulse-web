/**
 * Pure data shaping for the Overview: holdings -> positions, splits, movers.
 * No React, no formatting. Everything is converted into one display currency
 * with the `convertAmount` the page already uses, each row at its own rate.
 */
import type { Allocation, Performance } from '@/types/analytics';
import type { ConvertAmount } from '@/types/currency';
import type { Holding } from '@/types/portfolio';
import { convertAllocationForDisplay } from '@/utils/currencyTotals';
import { formatAllocationLabel, formatBrokerLabel } from '@/utils/labels';

/** Fields `GET /portfolio` sends that the shared `Holding` type does not list. */
export type OverviewHolding = Holding & {
  /** The holding's move today, in its own currency. */
  dayChange?: number | null;
  dayChangePercent?: number | null;
  accountName?: string | null;
  /**
   * Sector of the security. `GET /portfolio` does not send it today; the sector
   * split and the sector insights appear on their own once it does.
   */
  sector?: string | null;
};

/** One security, summed over every account that holds it. Money is in the display currency. */
export interface Position {
  /** Symbol plus native currency: unique per security. */
  id: string;
  symbol: string;
  name: string | null;
  logoUrl: string | null;
  /** The currency the security is held in. */
  currency: string;
  value: number;
  invested: number;
  pnl: number;
  /** Null when nothing was invested (no cost on record). */
  pnlPercent: number | null;
  /** Null when today's move is not known for any lot. */
  dayChange: number | null;
  dayChangePercent: number | null;
  /** Share of all investments, 0 to 100. */
  share: number;
  /** Where it is held, as shown to the user ("Maple Brokerage"). */
  accounts: string[];
  sector: string | null;
}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function nativeValue(holding: OverviewHolding): number {
  if (finite(holding.currentValue)) return holding.currentValue;
  if (finite(holding.currentPrice) && finite(holding.shares)) return holding.currentPrice * holding.shares;
  return finite(holding.totalInvested) ? holding.totalInvested : 0;
}

function nativeInvested(holding: OverviewHolding): number {
  if (finite(holding.totalInvested)) return holding.totalInvested;
  if (finite(holding.averagePurchasePrice) && finite(holding.shares)) {
    return holding.averagePurchasePrice * holding.shares;
  }
  return 0;
}

/** Today's move of one lot in its own currency, or null when the API did not say. */
function nativeDayChange(holding: OverviewHolding, value: number): number | null {
  if (finite(holding.dayChange)) return holding.dayChange;
  if (finite(holding.dayChangePercent) && holding.dayChangePercent > -100) {
    return value - value / (1 + holding.dayChangePercent / 100);
  }
  return null;
}

/** Where a holding sits, in the words the rest of the app uses. */
export function holdingAccountLabel(holding: OverviewHolding): string {
  const institution = holding.institutionName?.trim();
  if (institution) return institution;
  const broker = formatBrokerLabel(holding.broker);
  return broker || 'Other';
}

function cleanSector(sector: string | null | undefined): string | null {
  const text = typeof sector === 'string' ? sector.trim() : '';
  return text || null;
}

/** Positions, largest first. Lots of the same security in several accounts are added up. */
export function buildPositions(
  holdings: readonly OverviewHolding[],
  displayCurrency: string,
  convertAmount: ConvertAmount,
): Position[] {
  const bySecurity = new Map<string, Position>();

  for (const holding of holdings) {
    const symbol = String(holding.symbol ?? '').trim();
    if (!symbol) continue;
    const currency = String(holding.currency || 'USD').toUpperCase();
    const toDisplay = (amount: number) => convertAmount(amount, currency, displayCurrency);

    const valueNative = nativeValue(holding);
    const investedNative = nativeInvested(holding);
    const pnlNative = finite(holding.pnl) ? holding.pnl : valueNative - investedNative;
    const dayNative = nativeDayChange(holding, valueNative);

    const id = `${symbol.toUpperCase()}|${currency}`;
    const account = holdingAccountLabel(holding);
    const existing = bySecurity.get(id);
    if (existing) {
      existing.value += toDisplay(valueNative);
      existing.invested += toDisplay(investedNative);
      existing.pnl += toDisplay(pnlNative);
      if (dayNative != null) existing.dayChange = (existing.dayChange ?? 0) + toDisplay(dayNative);
      if (!existing.accounts.includes(account)) existing.accounts.push(account);
      existing.name ??= holding.companyName?.trim() || null;
      existing.logoUrl ??= holding.logoUrl ?? null;
      existing.sector ??= cleanSector(holding.sector);
    } else {
      bySecurity.set(id, {
        id,
        symbol,
        name: holding.companyName?.trim() || null,
        logoUrl: holding.logoUrl ?? null,
        currency,
        value: toDisplay(valueNative),
        invested: toDisplay(investedNative),
        pnl: toDisplay(pnlNative),
        pnlPercent: null,
        dayChange: dayNative == null ? null : toDisplay(dayNative),
        dayChangePercent: null,
        share: 0,
        accounts: [account],
        sector: cleanSector(holding.sector),
      });
    }
  }

  const positions = [...bySecurity.values()];
  const total = positions.reduce((sum, position) => sum + Math.max(0, position.value), 0);
  for (const position of positions) {
    position.share = total > 0 ? (Math.max(0, position.value) / total) * 100 : 0;
    position.pnlPercent = position.invested > 0 ? (position.pnl / position.invested) * 100 : null;
    if (position.dayChange != null) {
      const before = position.value - position.dayChange;
      position.dayChangePercent = before > 0 ? (position.dayChange / before) * 100 : null;
    }
  }
  return positions.sort((a, b) => b.value - a.value || a.symbol.localeCompare(b.symbol));
}

/**
 * Stand-in positions from the analytics responses, for when the holdings
 * request fails: the top holdings plus the largest winners and losers. It is
 * not the whole portfolio, so only lists (not the map or the insights) use it.
 */
export function positionsFromAnalytics(
  allocation: Allocation | null | undefined,
  performance: Performance | null | undefined,
  investmentsTotal: number,
  displayCurrency: string,
  convertAmount: ConvertAmount,
): Position[] {
  const bySecurity = new Map<string, Position>();
  const shareOf = (value: number) => (investmentsTotal > 0 ? (Math.max(0, value) / investmentsTotal) * 100 : 0);
  const blank = (symbol: string, currency: string, name: string | null | undefined): Position => ({
    id: `${symbol.toUpperCase()}|${currency}`,
    symbol,
    name: name?.trim() || null,
    logoUrl: null,
    currency,
    value: 0,
    invested: 0,
    pnl: 0,
    pnlPercent: null,
    dayChange: null,
    dayChangePercent: null,
    share: 0,
    accounts: [],
    sector: null,
  });

  for (const row of allocation?.topHoldings ?? []) {
    const symbol = String(row.symbol ?? '').trim();
    if (!symbol) continue;
    const currency = String(row.currency || 'USD').toUpperCase();
    const position = blank(symbol, currency, row.companyName);
    position.value = convertAmount(row.value || 0, currency, displayCurrency);
    position.pnl = convertAmount(row.pnl || 0, currency, displayCurrency);
    bySecurity.set(position.id, position);
  }
  for (const row of [...(performance?.winners ?? []), ...(performance?.losers ?? [])]) {
    const symbol = String(row.symbol ?? '').trim();
    if (!symbol) continue;
    const currency = String(row.currency || 'USD').toUpperCase();
    const id = `${symbol.toUpperCase()}|${currency}`;
    const position = bySecurity.get(id) ?? blank(symbol, currency, row.companyName);
    if (!bySecurity.has(id)) position.value = convertAmount(row.currentValue || 0, currency, displayCurrency);
    position.pnl = convertAmount(row.pnl || 0, currency, displayCurrency);
    if (finite(row.pnlPercentage)) position.pnlPercent = row.pnlPercentage;
    bySecurity.set(id, position);
  }

  return [...bySecurity.values()]
    .map((position) => {
      const invested = position.value - position.pnl;
      return {
        ...position,
        invested,
        pnlPercent: position.pnlPercent ?? (invested > 0 ? (position.pnl / invested) * 100 : null),
        share: shareOf(position.value),
      };
    })
    .sort((a, b) => b.value - a.value || a.symbol.localeCompare(b.symbol));
}

export function totalValue(positions: readonly Position[]): number {
  return positions.reduce((sum, position) => sum + Math.max(0, position.value), 0);
}

/** Combined share of the `count` largest positions. */
export function topShare(positions: readonly Position[], count: number): number {
  return positions.slice(0, count).reduce((sum, position) => sum + position.share, 0);
}

// ---------------------------------------------------------------- movers

export type MoverPeriod = 'today' | 'all';

export interface Mover {
  position: Position;
  amount: number;
  percent: number | null;
}

export interface Movers {
  gaining: Mover[];
  losing: Mover[];
}

/** Largest gains and losses by amount for the period. Flat and unknown moves are left out. */
export function buildMovers(positions: readonly Position[], period: MoverPeriod, limit = 3): Movers {
  const moves: Mover[] = [];
  for (const position of positions) {
    const amount = period === 'today' ? position.dayChange : position.pnl;
    const percent = period === 'today' ? position.dayChangePercent : position.pnlPercent;
    if (amount == null || !Number.isFinite(amount) || amount === 0) continue;
    moves.push({ position, amount, percent });
  }
  return {
    gaining: moves.filter((m) => m.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, limit),
    losing: moves.filter((m) => m.amount < 0).sort((a, b) => a.amount - b.amount).slice(0, limit),
  };
}

/** Best and worst mover today by percentage, for the "Today" tile. */
export function bestAndWorstToday(positions: readonly Position[]): { best: Position | null; worst: Position | null } {
  const known = positions.filter((p) => p.dayChangePercent != null && p.dayChangePercent !== 0);
  if (known.length === 0) return { best: null, worst: null };
  const sorted = [...known].sort((a, b) => (b.dayChangePercent ?? 0) - (a.dayChangePercent ?? 0));
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  return {
    best: best && (best.dayChangePercent ?? 0) > 0 ? best : null,
    worst: worst && (worst.dayChangePercent ?? 0) < 0 ? worst : null,
  };
}

// ---------------------------------------------------------------- splits

export type SplitDimension = 'currency' | 'institution' | 'account' | 'sector';

export interface SplitRow {
  /** Stable key of the entity: what its colour follows. */
  key: string;
  label: string;
  value: number;
  /** 0 to 100. */
  percent: number;
}

export interface Split {
  dimension: SplitDimension;
  rows: SplitRow[];
}

/** Name used for securities with no sector on record. */
export const UNCLASSIFIED_SECTOR = 'Unclassified';

function toRows(entries: readonly { key: string; label: string; value: number }[]): SplitRow[] {
  const positive = entries.filter((entry) => entry.value > 0);
  const total = positive.reduce((sum, entry) => sum + entry.value, 0);
  return positive
    .map((entry) => ({ ...entry, percent: total > 0 ? (entry.value / total) * 100 : 0 }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

/** Value of each sector, with securities that have none under "Unclassified". */
export function sectorRows(positions: readonly Position[]): SplitRow[] {
  const totals = new Map<string, number>();
  for (const position of positions) {
    const sector = position.sector ?? UNCLASSIFIED_SECTOR;
    totals.set(sector, (totals.get(sector) ?? 0) + Math.max(0, position.value));
  }
  return toRows([...totals.entries()].map(([sector, value]) => ({ key: sector, label: sector, value })));
}

/**
 * The ways to split the money that the data supports, in display order.
 * Currency, institution and account type come from the allocation API (cash
 * balances included); sector comes from the holdings and only when at least
 * one of them carries a sector.
 */
export function buildSplits(
  allocation: Allocation | null | undefined,
  positions: readonly Position[],
  displayCurrency: string,
  convertAmount: ConvertAmount,
): Split[] {
  const converted = convertAllocationForDisplay(allocation, displayCurrency, convertAmount);
  const splits: Split[] = [];

  const add = (dimension: SplitDimension, rows: SplitRow[]) => {
    if (rows.length > 0) splits.push({ dimension, rows });
  };

  add(
    'currency',
    toRows(
      (converted?.byCurrency ?? []).map((row) => ({
        key: String(row.currency),
        label: formatAllocationLabel(row.currency, 'currency'),
        value: row.value || 0,
      })),
    ),
  );
  add(
    'institution',
    toRows(
      (converted?.byBroker ?? []).map((row) => ({
        key: String(row.broker),
        label: formatAllocationLabel(row.broker, 'broker'),
        value: row.value || 0,
      })),
    ),
  );
  add(
    'account',
    toRows(
      (converted?.byAccountType ?? []).map((row) => ({
        key: String(row.type),
        label: formatAllocationLabel(row.type, 'type'),
        value: row.value || 0,
      })),
    ),
  );
  if (positions.some((position) => position.sector != null)) add('sector', sectorRows(positions));

  return splits;
}

/** Keep the first `limit` rows and fold the rest into one "Other" row. */
export function foldRows(rows: readonly SplitRow[], limit: number): { rows: SplitRow[]; folded: number } {
  if (rows.length <= limit) return { rows: [...rows], folded: 0 };
  const rest = rows.slice(limit);
  const other: SplitRow = {
    key: '__other__',
    label: 'Other',
    value: rest.reduce((sum, row) => sum + row.value, 0),
    percent: rest.reduce((sum, row) => sum + row.percent, 0),
  };
  return { rows: [...rows.slice(0, limit), other], folded: rest.length };
}

// ---------------------------------------------------------------- gain breakdown

export interface GainRow {
  key: string;
  label: string;
  /** Gain in the display currency. */
  gain: number;
  /** Money put in, in the display currency. */
  invested: number;
  /** Null when nothing was invested. */
  returnPercent: number | null;
  holdingsCount: number;
}

const returnOf = (gain: number, invested: number) => (invested > 0 ? (gain / invested) * 100 : null);

/** Unrealized gain per holding currency, from the performance API. Largest gain first. */
export function gainByCurrency(
  performance: Performance | null | undefined,
  displayCurrency: string,
  convertAmount: ConvertAmount,
): GainRow[] {
  return (performance?.byCurrency ?? [])
    .map((row) => {
      const currency = String(row.currency || 'USD').toUpperCase();
      const gain = convertAmount(row.pnl || 0, currency, displayCurrency);
      const invested = convertAmount(row.invested || 0, currency, displayCurrency);
      return {
        key: currency,
        label: currency,
        gain,
        invested,
        returnPercent: returnOf(gain, invested),
        holdingsCount: row.holdingsCount ?? 0,
      };
    })
    .sort((a, b) => b.gain - a.gain);
}

/** Unrealized gain per place the holdings sit (institution, or broker for hand-entered ones). */
export function gainByAccount(
  holdings: readonly OverviewHolding[],
  displayCurrency: string,
  convertAmount: ConvertAmount,
): GainRow[] {
  const groups = new Map<string, GainRow>();
  for (const holding of holdings) {
    if (!String(holding.symbol ?? '').trim()) continue;
    const currency = String(holding.currency || 'USD').toUpperCase();
    const label = holdingAccountLabel(holding);
    const value = nativeValue(holding);
    const invested = nativeInvested(holding);
    const pnl = finite(holding.pnl) ? holding.pnl : value - invested;
    const row = groups.get(label) ?? { key: label, label, gain: 0, invested: 0, returnPercent: null, holdingsCount: 0 };
    row.gain += convertAmount(pnl, currency, displayCurrency);
    row.invested += convertAmount(invested, currency, displayCurrency);
    row.holdingsCount += 1;
    groups.set(label, row);
  }
  return [...groups.values()]
    .map((row) => ({ ...row, returnPercent: returnOf(row.gain, row.invested) }))
    .sort((a, b) => b.gain - a.gain || a.label.localeCompare(b.label));
}
