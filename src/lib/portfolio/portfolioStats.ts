/**
 * The portfolio numbers that more than one page prints: how concentrated the
 * money is ("top 5"), and how many holdings are above or below cost. Overview
 * and Holdings both call these functions, so the two pages cannot disagree.
 *
 * Pure: no React, no formatting, no API types. A page maps its rows to `Lot`s
 * (one per holding in one account, money already in the display currency) and
 * asks.
 *
 * Definitions, the same everywhere:
 *  - A HOLDING (lot) is one security in one account: what `GET /portfolio`
 *    lists and what the Holdings page shows as a row. Counts of holdings
 *    ("188 holdings", "6 are down more than 10%", "25 above cost") count lots.
 *  - A SECURITY is every lot of the same symbol and currency added up. How
 *    concentrated the money is (largest, top 5, the map) is about securities:
 *    the same fund in two accounts is one exposure.
 *  - Shares are of INVESTMENTS (the sum of the holdings' values). Cash
 *    balances are not part of the denominator.
 *  - A lot whose cost is not known has no gain: it is left out of every gain
 *    total, percentage and above / below count, and counted as "cost unknown".
 */

/** A holding this far below what was paid for it counts as "down". Percent. */
export const DOWN_THRESHOLD_PERCENT = 10;
/** How many of the largest securities "top N" adds up. */
export const TOP_COUNT = 5;

export interface Lot {
  symbol: string;
  /** The currency the security is held in (part of its identity). */
  currency: string;
  /** Current value in the display currency. */
  value: number;
  /** What was paid, in the display currency. Null: not known. */
  cost: number | null;
  /** Value minus cost in the display currency. Null: cost not known. */
  gain: number | null;
}

export interface Security {
  /** Symbol plus currency: unique per security. */
  key: string;
  symbol: string;
  currency: string;
  value: number;
  /** Cost and gain over the lots whose cost is known. Null when none is. */
  cost: number | null;
  gain: number | null;
  /** Null when no cost is known, or the known cost is not positive. */
  gainPercent: number | null;
  /** Number of lots (accounts) that hold it. */
  lots: number;
  /** Percent of investments, 0 to 100. */
  share: number;
}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Identity of a security: the same symbol in the same currency. */
export function securityKey(symbol: string | null | undefined, currency: string | null | undefined): string {
  return `${String(symbol ?? '').trim().toUpperCase()}|${String(currency ?? '').trim().toUpperCase()}`;
}

/** Is the cost of this lot known (so it has a gain)? */
export function costKnown(lot: Pick<Lot, 'cost' | 'gain'>): boolean {
  return finite(lot.cost) && finite(lot.gain);
}

/** Gain over cost in percent. Null: cost unknown or not positive. */
export function gainPercentOf(lot: Pick<Lot, 'cost' | 'gain'>): number | null {
  if (!costKnown(lot)) return null;
  const cost = lot.cost as number;
  if (!(cost > 0)) return null;
  // Rounded to a millionth of a percent: a holding exactly on a threshold must fall on
  // the same side however its gain was worked out (API `pnl`, or value minus cost).
  return Math.round(((lot.gain as number) / cost) * 100 * 1e6) / 1e6;
}

/** Is this lot more than `threshold` percent below what was paid for it? */
export function isDownMoreThan(lot: Pick<Lot, 'cost' | 'gain'>, threshold = DOWN_THRESHOLD_PERCENT): boolean {
  const percent = gainPercentOf(lot);
  return percent != null && percent <= -threshold;
}

/** Sum of the lots' values: the denominator of every share. Negative values count as zero. */
export function investmentsTotal(lots: readonly Pick<Lot, 'value'>[]): number {
  return lots.reduce((sum, lot) => sum + (finite(lot.value) ? Math.max(0, lot.value) : 0), 0);
}

/**
 * Securities, largest first: lots of the same symbol and currency added up.
 * `total` is the denominator of `share`; by default the lots given. Pass the
 * total of ALL holdings when the lots are a filtered view.
 */
export function mergeSecurities(lots: readonly Lot[], total: number = investmentsTotal(lots)): Security[] {
  const byKey = new Map<string, Security>();
  for (const lot of lots) {
    if (!String(lot.symbol ?? '').trim()) continue;
    const key = securityKey(lot.symbol, lot.currency);
    const security =
      byKey.get(key) ??
      ({
        key,
        symbol: lot.symbol.trim(),
        currency: String(lot.currency ?? '').trim().toUpperCase(),
        value: 0,
        cost: null,
        gain: null,
        gainPercent: null,
        lots: 0,
        share: 0,
      } satisfies Security);
    security.value += finite(lot.value) ? lot.value : 0;
    if (costKnown(lot)) {
      security.cost = (security.cost ?? 0) + (lot.cost as number);
      security.gain = (security.gain ?? 0) + (lot.gain as number);
    }
    security.lots += 1;
    byKey.set(key, security);
  }
  const securities = [...byKey.values()];
  for (const security of securities) {
    security.share = total > 0 ? (Math.max(0, security.value) / total) * 100 : 0;
    security.gainPercent = gainPercentOf(security);
  }
  return securities.sort((a, b) => b.value - a.value || a.symbol.localeCompare(b.symbol));
}

export interface Concentration {
  /** Holdings: one per security per account. */
  holdings: number;
  /** Distinct securities among them. */
  securities: number;
  /** The largest security; null with no holdings. */
  largest: Security | null;
  /** How many securities `topShare` adds up: `TOP_COUNT`, or fewer when there are fewer. */
  topCount: number;
  /** Combined share of the `topCount` largest securities, 0 to 100. */
  topShare: number;
}

/** How concentrated the money is, from securities (not per-account lots). */
export function concentrationOf(
  lots: readonly Lot[],
  options: { topCount?: number; total?: number } = {},
): Concentration {
  const securities = mergeSecurities(lots, options.total ?? investmentsTotal(lots));
  const topCount = Math.min(options.topCount ?? TOP_COUNT, securities.length);
  return {
    holdings: lots.filter((lot) => String(lot.symbol ?? '').trim()).length,
    securities: securities.length,
    largest: securities[0] ?? null,
    topCount,
    topShare: securities.slice(0, topCount).reduce((sum, security) => sum + security.share, 0),
  };
}

export interface CostStanding {
  /** Holdings worth more than was paid / less / exactly the same. */
  above: number;
  below: number;
  level: number;
  /** Holdings whose cost is not known: in none of the three. */
  unknown: number;
}

/** How many holdings sit above and below cost. Unknown cost is its own bucket. */
export function costStanding(lots: readonly Lot[]): CostStanding {
  const standing: CostStanding = { above: 0, below: 0, level: 0, unknown: 0 };
  for (const lot of lots) {
    if (!costKnown(lot)) standing.unknown += 1;
    else if ((lot.gain as number) > 0) standing.above += 1;
    else if ((lot.gain as number) < 0) standing.below += 1;
    else standing.level += 1;
  }
  return standing;
}

export interface DownHolding {
  symbol: string;
  currency: string;
  gainPercent: number;
  /** How far below cost, positive, in the display currency. */
  shortfall: number;
}

export interface DownHoldings {
  /** Holdings (lots) more than the threshold below cost. */
  count: number;
  /** Worst first. One entry per holding, so a symbol can appear twice. */
  items: DownHolding[];
  /** Their symbols, worst first, each once. */
  symbols: string[];
  /** Together, how far below cost (positive). */
  shortfall: number;
  thresholdPercent: number;
}

/** The holdings that are more than `threshold` percent below cost. */
export function holdingsDown(lots: readonly Lot[], threshold = DOWN_THRESHOLD_PERCENT): DownHoldings {
  const items: DownHolding[] = [];
  for (const lot of lots) {
    if (!isDownMoreThan(lot, threshold)) continue;
    items.push({
      symbol: lot.symbol,
      currency: lot.currency,
      gainPercent: gainPercentOf(lot) as number,
      shortfall: -(lot.gain as number),
    });
  }
  items.sort((a, b) => a.gainPercent - b.gainPercent || a.symbol.localeCompare(b.symbol));
  return {
    count: items.length,
    items,
    symbols: [...new Set(items.map((item) => item.symbol))],
    shortfall: items.reduce((sum, item) => sum + item.shortfall, 0),
    thresholdPercent: threshold,
  };
}

/** Gain totals over the holdings whose cost is known. */
export function gainTotals(lots: readonly Lot[]): { gain: number; cost: number; percent: number | null; unknown: number } {
  let gain = 0;
  let cost = 0;
  let unknown = 0;
  for (const lot of lots) {
    if (!costKnown(lot)) {
      unknown += 1;
      continue;
    }
    gain += lot.gain as number;
    cost += lot.cost as number;
  }
  return { gain, cost, percent: cost > 0 ? (gain / cost) * 100 : null, unknown };
}

// ---------------------------------------------------------------- one holding's money

/**
 * The money fields of a holding as `GET /portfolio` sends them. Cost fields
 * are null when the API does not know what was paid (`costKnown: false`);
 * older servers always send numbers and no `costKnown`.
 */
export interface HoldingMoneyFields {
  shares?: number | null;
  currentValue?: number | null;
  currentPrice?: number | null;
  totalInvested?: number | null;
  averagePurchasePrice?: number | null;
  pnl?: number | null;
  costKnown?: boolean | null;
}

export interface HoldingMoney {
  /** Current value in the holding's own currency. */
  value: number;
  /** What was paid, in the holding's own currency. Null: not known. */
  cost: number | null;
  /** The API's `pnl` when it sends one, otherwise value minus cost. Null: cost not known. */
  gain: number | null;
  /** Gain over cost in percent. Null: cost not known or not positive. */
  gainPercent: number | null;
  costKnown: boolean;
}

/**
 * Value, cost and gain of one holding in its own currency. Overview and
 * Holdings both read a holding's money here, so a holding can never have one
 * gain on one page and another on the other.
 *
 * The cost is unknown when the API says so (`costKnown: false`), when it sends
 * no cost at all, or (older servers) when it sends no amount invested and an
 * average price of zero, which is how an unknown cost is stored. An unknown
 * cost has no gain: never zero, never value minus nothing.
 */
export function holdingMoney(holding: HoldingMoneyFields): HoldingMoney {
  const shares = finite(holding.shares) ? holding.shares : null;
  const invested = finite(holding.totalInvested) ? holding.totalInvested : null;
  const average = finite(holding.averagePurchasePrice) ? holding.averagePurchasePrice : null;
  const fromAverage = average !== null && shares !== null ? average * shares : null;

  let cost: number | null = null;
  if (holding.costKnown !== false) {
    if (invested !== null) cost = invested;
    else if (fromAverage !== null && (holding.costKnown === true || fromAverage > 0)) cost = fromAverage;
  }

  let value: number;
  if (finite(holding.currentValue)) value = holding.currentValue;
  else if (finite(holding.currentPrice) && shares !== null) value = holding.currentPrice * shares;
  else value = cost ?? 0;

  if (cost === null) return { value, cost: null, gain: null, gainPercent: null, costKnown: false };
  const gain = finite(holding.pnl) ? holding.pnl : value - cost;
  return { value, cost, gain, gainPercent: gainPercentOf({ cost, gain }), costKnown: true };
}
