/**
 * Pure data shaping for the Overview: holdings -> positions, splits, movers.
 * No React, no formatting. Everything is converted into one display currency
 * with the `convertAmount` the page already uses, each row at its own rate.
 */
import type { Allocation, Performance } from '@/types/analytics';
import type { ConvertAmount } from '@/types/currency';
import type { Holding } from '@/types/portfolio';
import { convertAllocationForDisplay } from '@/utils/currencyTotals';
import { describeAccountType, formatAllocationLabel, formatBrokerLabel, humanizeLabel } from '@/utils/labels';
import { costKnown, securityKey, type Lot } from '@/lib/portfolio/portfolioStats';

/**
 * A holding as `GET /portfolio` sends it. Cost and gain can be null: the API
 * sends `costKnown: false` with null cost fields for a holding whose cost it
 * does not know (older servers always send numbers).
 */
export type OverviewHolding = Omit<Holding, 'totalInvested' | 'averagePurchasePrice' | 'pnl'> & {
  totalInvested?: number | null;
  averagePurchasePrice?: number | null;
  pnl?: number | null;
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
  /** Symbol plus native currency: unique per security (`securityKey`). */
  id: string;
  symbol: string;
  name: string | null;
  logoUrl: string | null;
  /** The currency the security is held in. */
  currency: string;
  value: number;
  /** Cost of the lots whose cost is known (0 when none is). */
  invested: number;
  /** Gain over the lots whose cost is known. Null: the cost of no lot is known. */
  pnl: number | null;
  /** Null when nothing was invested or the cost is not known. */
  pnlPercent: number | null;
  /** False when the cost of no lot is known. Missing means known. */
  costKnown?: boolean;
  /** How many holdings (accounts) make up the position. */
  lots?: number;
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

/**
 * Cost and gain of one holding in its own currency, or null when the cost is
 * not known: the API said so (`costKnown: false`), or sent no cost at all.
 */
function nativeCost(holding: OverviewHolding, value: number): { invested: number; pnl: number } | null {
  if (holding.costKnown === false) return null;
  const hasCost =
    finite(holding.totalInvested) || (finite(holding.averagePurchasePrice) && finite(holding.shares));
  if (!hasCost) return null;
  const invested = nativeInvested(holding);
  return { invested, pnl: finite(holding.pnl) ? holding.pnl : value - invested };
}

interface HoldingLot extends Lot {
  holding: OverviewHolding;
  dayChange: number | null;
}

/** One lot per holding that has a symbol, money in the display currency. */
function toLots(
  holdings: readonly OverviewHolding[],
  displayCurrency: string,
  convertAmount: ConvertAmount,
): HoldingLot[] {
  const lots: HoldingLot[] = [];
  for (const holding of holdings) {
    const symbol = String(holding.symbol ?? '').trim();
    if (!symbol) continue;
    const currency = String(holding.currency || 'USD').toUpperCase();
    const toDisplay = (amount: number) => convertAmount(amount, currency, displayCurrency);
    const valueNative = nativeValue(holding);
    const cost = nativeCost(holding, valueNative);
    const dayNative = nativeDayChange(holding, valueNative);
    lots.push({
      holding,
      symbol,
      currency,
      value: toDisplay(valueNative),
      cost: cost ? toDisplay(cost.invested) : null,
      gain: cost ? toDisplay(cost.pnl) : null,
      dayChange: dayNative == null ? null : toDisplay(dayNative),
    });
  }
  return lots;
}

/**
 * The holdings as lots for the shared portfolio numbers
 * (`@/lib/portfolio/portfolioStats`): one per holding, in the display currency.
 */
export function buildLots(
  holdings: readonly OverviewHolding[],
  displayCurrency: string,
  convertAmount: ConvertAmount,
): Lot[] {
  return toLots(holdings, displayCurrency, convertAmount).map(({ symbol, currency, value, cost, gain }) => ({
    symbol,
    currency,
    value,
    cost,
    gain,
  }));
}

/** Lots for code that only has positions (tests, the analytics fallback): one per position. */
export function lotsFromPositions(positions: readonly Position[]): Lot[] {
  return positions.map((position) => ({
    symbol: position.symbol,
    currency: position.currency,
    value: position.value,
    cost: position.costKnown === false || position.pnl == null ? null : position.invested,
    gain: position.costKnown === false ? null : position.pnl,
  }));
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
  if (institution) return humanizeLabel(institution);
  // A holding typed in by hand has no institution: say so rather than print the key.
  if (String(holding.broker ?? '').trim().toLowerCase() === 'manual') return 'Added by hand';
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
  const lots = toLots(holdings, displayCurrency, convertAmount);

  for (const lot of lots) {
    const { holding } = lot;
    const id = securityKey(lot.symbol, lot.currency);
    const account = holdingAccountLabel(holding);
    const position =
      bySecurity.get(id) ??
      ({
        id,
        symbol: lot.symbol,
        name: null,
        logoUrl: null,
        currency: lot.currency,
        value: 0,
        invested: 0,
        pnl: null,
        pnlPercent: null,
        costKnown: false,
        lots: 0,
        dayChange: null,
        dayChangePercent: null,
        share: 0,
        accounts: [],
        sector: null,
      } satisfies Position);
    position.value += lot.value;
    if (costKnown(lot)) {
      position.costKnown = true;
      position.invested += lot.cost as number;
      position.pnl = (position.pnl ?? 0) + (lot.gain as number);
    }
    position.lots = (position.lots ?? 0) + 1;
    if (lot.dayChange != null) position.dayChange = (position.dayChange ?? 0) + lot.dayChange;
    if (!position.accounts.includes(account)) position.accounts.push(account);
    position.name ??= holding.companyName?.trim() || null;
    position.logoUrl ??= holding.logoUrl ?? null;
    position.sector ??= cleanSector(holding.sector);
    bySecurity.set(id, position);
  }

  const positions = [...bySecurity.values()];
  const total = positions.reduce((sum, position) => sum + Math.max(0, position.value), 0);
  for (const position of positions) {
    position.share = total > 0 ? (Math.max(0, position.value) / total) * 100 : 0;
    position.pnlPercent =
      position.pnl != null && position.invested > 0 ? (position.pnl / position.invested) * 100 : null;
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
      const pnl = position.pnl ?? 0;
      const invested = position.value - pnl;
      return {
        ...position,
        invested,
        pnlPercent: position.pnlPercent ?? (invested > 0 ? (pnl / invested) * 100 : null),
        share: shareOf(position.value),
      };
    })
    .sort((a, b) => b.value - a.value || a.symbol.localeCompare(b.symbol));
}

export function totalValue(positions: readonly Position[]): number {
  return positions.reduce((sum, position) => sum + Math.max(0, position.value), 0);
}

/**
 * Combined share of the `count` largest positions. Positions are securities,
 * so this is the same number as `concentrationOf(lots).topShare`.
 */
export function topShare(positions: readonly Position[], count: number): number {
  return positions.slice(0, count).reduce((sum, position) => sum + position.share, 0);
}

// ---------------------------------------------------------------- holdings map

/** How small a map box may get before it is left to the summary line, and how many boxes fit. */
export const MAP_RULES = {
  /** A box needs about this many square pixels to print a symbol. */
  minTileArea: 52 * 42,
  /** One box per this many square pixels of map, at most. */
  areaPerTile: 64 * 52,
  /** Always draw this many when there are that many, however small. */
  minTiles: 6,
  /** Never more than this, however wide the screen. */
  maxTiles: 72,
  /** Used until the map has been measured. */
  unmeasuredTiles: 24,
} as const;

/**
 * How many of the largest positions get their own box in a map of the given
 * size: as many as stay legible, so a wide screen shows more than a phone.
 * `values` are the positions' values, largest first. Boxes share the map among
 * themselves (the rest is summarised under the map, not drawn as a box), so a
 * box's area is its share of the boxes drawn.
 */
export function mapTileCount(values: readonly number[], width: number, height: number, cap?: number): number {
  const positive = values.filter((value) => value > 0);
  if (cap != null) return Math.min(positive.length, Math.max(0, Math.floor(cap)));
  if (!(width > 0) || !(height > 0)) return Math.min(positive.length, MAP_RULES.unmeasuredTiles);
  const area = width * height;
  const most = Math.min(MAP_RULES.maxTiles, Math.max(MAP_RULES.minTiles, Math.floor(area / MAP_RULES.areaPerTile)));
  let drawn = 0;
  let count = 0;
  for (const value of positive) {
    if (count >= most) break;
    const tileArea = (value / (drawn + value)) * area;
    if (count >= MAP_RULES.minTiles && tileArea < MAP_RULES.minTileArea) break;
    drawn += value;
    count += 1;
  }
  // Leaving out a single position saves nothing: draw it.
  return positive.length - count === 1 && count < MAP_RULES.maxTiles ? count + 1 : count;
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
    // "All time" needs a cost: a holding with unknown cost has no gain to rank.
    if (period === 'all' && position.costKnown === false) continue;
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
  /** One sentence explaining the row, when its label needs it. */
  note?: string;
}

export interface Split {
  dimension: SplitDimension;
  rows: SplitRow[];
}

/** Name used for securities with no sector on record. */
export const UNCLASSIFIED_SECTOR = 'Unclassified';

function toRows(entries: readonly { key: string; label: string; value: number; note?: string }[]): SplitRow[] {
  // Two raw keys can mean the same thing ("TFSA" and "tfsa", null and "unknown"): one row per key.
  const merged = new Map<string, { key: string; label: string; value: number; note?: string }>();
  for (const entry of entries) {
    const existing = merged.get(entry.key);
    if (existing) existing.value += entry.value;
    else merged.set(entry.key, { ...entry });
  }
  const positive = [...merged.values()].filter((entry) => entry.value > 0);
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
  return toRows(
    [...totals.entries()].map(([sector, value]) => ({ key: sector, label: humanizeLabel(sector), value })),
  );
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
      // The type is whatever the API sends; a missing one is "Other accounts", never a guess.
      (converted?.byAccountType ?? []).map((row) => ({
        ...describeAccountType(row.type),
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
  /** Gain in the display currency, over the holdings whose cost is known. */
  gain: number;
  /** Money put in, in the display currency (known cost only). */
  invested: number;
  /** Holdings left out of `gain` because their cost is not known. */
  unknownCostCount?: number;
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
        label: formatAllocationLabel(currency, 'currency'),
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
  for (const lot of toLots(holdings, displayCurrency, convertAmount)) {
    const label = holdingAccountLabel(lot.holding);
    const row =
      groups.get(label) ??
      ({ key: label, label, gain: 0, invested: 0, returnPercent: null, holdingsCount: 0, unknownCostCount: 0 } satisfies GainRow);
    if (costKnown(lot)) {
      row.gain += lot.gain as number;
      row.invested += lot.cost as number;
    } else {
      row.unknownCostCount = (row.unknownCostCount ?? 0) + 1;
    }
    row.holdingsCount += 1;
    groups.set(label, row);
  }
  return [...groups.values()]
    .map((row) => ({ ...row, returnPercent: returnOf(row.gain, row.invested) }))
    .sort((a, b) => b.gain - a.gain || a.label.localeCompare(b.label));
}
