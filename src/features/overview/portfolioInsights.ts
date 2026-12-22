/**
 * Portfolio insights for the Overview, worked out in the browser from data the
 * page already loads. Pure rules, no model call, no formatting: each rule
 * returns a fact with numbers, and `overviewInsights.tsx` writes the sentence
 * (so amounts go through the masking formatters).
 *
 * Nothing here names a holding, sector, currency or institution. Every rule is
 * a threshold on shares and moves, so new data needs no code change.
 *
 * Ids: `<kind>:<subject>[:<band>]`, letters, digits and `_ - . :` only, which
 * is what the insight preferences endpoint accepts. "Dismiss" remembers the id,
 * so a rule that can get worse carries a band (a 10-point step): a dismissed
 * card stays away while things are the same and comes back when they move on.
 * "Don't show this kind again" remembers `kind`.
 */
import type { AnalyticsSummary } from '@/types/analytics';
import {
  lotsFromPositions,
  totalValue,
  UNCLASSIFIED_SECTOR,
  type Position,
} from '@/features/overview/overviewModel';
import {
  concentrationOf,
  DOWN_THRESHOLD_PERCENT,
  holdingsDown,
  TOP_COUNT,
  type Lot,
} from '@/lib/portfolio/portfolioStats';

/** Rule thresholds, in one place. Percentages are 0 to 100. */
export const INSIGHT_RULES = {
  /** One holding at or above this share of investments. */
  holdingShare: 15,
  /** Otherwise, the largest N holdings together at or above this share. */
  topCount: TOP_COUNT,
  topShare: 50,
  /** One sector at or above this share. */
  sectorShare: 35,
  /** Holdings with no sector at or above this share (only when sectors are known at all). */
  unclassifiedShare: 10,
  /** Money held in one currency other than the display currency. */
  currencyShare: 40,
  /** A holding this far below what was paid for it. */
  underwaterPercent: DOWN_THRESHOLD_PERCENT,
  /** A holding that moved this much today. */
  moverPercent: 3,
  /** Width of the band in ids of rules that can get worse. */
  band: 10,
} as const;

export type PortfolioInsightKind =
  | 'prices_stale'
  | 'holding_concentration'
  | 'top_concentration'
  | 'sector_concentration'
  | 'currency_exposure'
  | 'holdings_underwater'
  | 'big_mover'
  | 'sector_unclassified';

interface FactBase {
  /** Stable id of this fact. */
  id: string;
  kind: PortfolioInsightKind;
}

export type PortfolioInsightFact =
  | (FactBase & { kind: 'prices_stale'; staleCount: number; syncFailed: boolean; pricesAsOf: string | null })
  | (FactBase & {
      kind: 'holding_concentration';
      symbol: string;
      name: string | null;
      share: number;
      value: number;
      topCount: number;
      topShare: number;
    })
  | (FactBase & { kind: 'top_concentration'; topCount: number; topShare: number; largestSymbol: string; largestShare: number })
  | (FactBase & { kind: 'sector_concentration'; sector: string; share: number; value: number; holdingsCount: number })
  | (FactBase & {
      kind: 'currency_exposure';
      currency: string;
      share: number;
      value: number;
      /** What a 1% move of that currency does to the total, in the display currency. */
      onePercentMove: number;
      displayCurrency: string;
    })
  | (FactBase & {
      kind: 'holdings_underwater';
      count: number;
      /** How far below cost they are together (positive). */
      shortfall: number;
      thresholdPercent: number;
      /** Set when it is a single holding, so the action can open it. */
      onlySymbol: string | null;
    })
  | (FactBase & {
      kind: 'big_mover';
      symbol: string;
      name: string | null;
      percent: number;
      amount: number;
      value: number;
    })
  | (FactBase & { kind: 'sector_unclassified'; share: number; value: number; count: number });

export interface PortfolioInsightInput {
  /** Positions in the display currency, largest first (`buildPositions`). */
  positions: readonly Position[];
  /**
   * The holdings behind the positions, one per account (`buildLots`). Counts
   * of holdings and the concentration numbers come from these through the
   * shared portfolio numbers, so they match the Holdings page. Left out, each
   * position counts as one holding.
   */
  lots?: readonly Lot[];
  displayCurrency: string;
  /** Freshness fields of the analytics summary. */
  summary?: Pick<AnalyticsSummary, 'pricesAsOf' | 'stalePriceCount' | 'lastSync'> | null;
  /** YYYY-MM-DD, for facts that are about one day. */
  today: string;
}

/** Make any text safe for an insight id. */
export function idPart(value: string | number): string {
  return String(value).trim().replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 48) || '_';
}

const band = (share: number) => Math.floor(share / INSIGHT_RULES.band) * INSIGHT_RULES.band;

function pricesStale(input: PortfolioInsightInput): PortfolioInsightFact | null {
  const staleCount = Math.max(0, Math.floor(input.summary?.stalePriceCount ?? 0));
  const syncFailed = input.summary?.lastSync?.status === 'failed';
  if (staleCount === 0 && !syncFailed) return null;
  const pricesAsOf = input.summary?.pricesAsOf ?? null;
  return {
    id: `prices_stale:${idPart(pricesAsOf ?? input.today)}`,
    kind: 'prices_stale',
    staleCount,
    syncFailed,
    pricesAsOf,
  };
}

function concentration(input: PortfolioInsightInput): PortfolioInsightFact | null {
  const { positions } = input;
  const numbers = concentrationOf(input.lots ?? lotsFromPositions(positions));
  const largest = numbers.largest;
  if (!largest || numbers.securities < 2) return null;
  const count = numbers.topCount;
  const together = numbers.topShare;

  if (largest.share >= INSIGHT_RULES.holdingShare) {
    return {
      id: `holding_concentration:${idPart(largest.key)}:${band(largest.share)}`,
      kind: 'holding_concentration',
      symbol: largest.symbol,
      name: positions.find((position) => position.id === largest.key)?.name ?? null,
      share: largest.share,
      value: largest.value,
      topCount: count,
      topShare: together,
    };
  }
  // With few holdings the top N are most of the money by arithmetic alone, so the
  // rule needs at least twice as many securities as it counts.
  if (numbers.securities >= count * 2 && together >= INSIGHT_RULES.topShare) {
    return {
      id: `top_concentration:${count}:${band(together)}`,
      kind: 'top_concentration',
      topCount: count,
      topShare: together,
      largestSymbol: largest.symbol,
      largestShare: largest.share,
    };
  }
  return null;
}

function sectors(input: PortfolioInsightInput): PortfolioInsightFact[] {
  const { positions } = input;
  // No sector on any holding means the API does not send sectors: say nothing.
  if (!positions.some((position) => position.sector != null)) return [];
  const total = totalValue(positions);
  if (total <= 0) return [];

  const bySector = new Map<string, { value: number; count: number }>();
  for (const position of positions) {
    const key = position.sector ?? UNCLASSIFIED_SECTOR;
    const entry = bySector.get(key) ?? { value: 0, count: 0 };
    entry.value += Math.max(0, position.value);
    entry.count += 1;
    bySector.set(key, entry);
  }

  const facts: PortfolioInsightFact[] = [];
  const named = [...bySector.entries()]
    .filter(([sector]) => sector !== UNCLASSIFIED_SECTOR)
    .sort((a, b) => b[1].value - a[1].value);
  const top = named[0];
  if (top && named.length > 1) {
    const share = (top[1].value / total) * 100;
    if (share >= INSIGHT_RULES.sectorShare) {
      facts.push({
        id: `sector_concentration:${idPart(top[0])}:${band(share)}`,
        kind: 'sector_concentration',
        sector: top[0],
        share,
        value: top[1].value,
        holdingsCount: top[1].count,
      });
    }
  }

  const unclassified = bySector.get(UNCLASSIFIED_SECTOR);
  if (unclassified) {
    const share = (unclassified.value / total) * 100;
    if (share >= INSIGHT_RULES.unclassifiedShare) {
      facts.push({
        id: `sector_unclassified:${band(share)}`,
        kind: 'sector_unclassified',
        share,
        value: unclassified.value,
        count: unclassified.count,
      });
    }
  }
  return facts;
}

function currencyExposure(input: PortfolioInsightInput): PortfolioInsightFact | null {
  const total = totalValue(input.positions);
  if (total <= 0) return null;
  const byCurrency = new Map<string, number>();
  for (const position of input.positions) {
    byCurrency.set(position.currency, (byCurrency.get(position.currency) ?? 0) + Math.max(0, position.value));
  }
  const display = input.displayCurrency.toUpperCase();
  const foreign = [...byCurrency.entries()]
    .filter(([currency]) => currency !== display)
    .sort((a, b) => b[1] - a[1])[0];
  if (!foreign) return null;
  const share = (foreign[1] / total) * 100;
  if (share < INSIGHT_RULES.currencyShare) return null;
  return {
    id: `currency_exposure:${idPart(foreign[0])}:${band(share)}`,
    kind: 'currency_exposure',
    currency: foreign[0],
    share,
    value: foreign[1],
    onePercentMove: foreign[1] / 100,
    displayCurrency: display,
  };
}

function underwater(input: PortfolioInsightInput): PortfolioInsightFact | null {
  // Holdings (one per account), the same count as the Holdings page's "Down more than 10%".
  const down = holdingsDown(input.lots ?? lotsFromPositions(input.positions), INSIGHT_RULES.underwaterPercent);
  if (down.count === 0) return null;
  return {
    id: `holdings_underwater:${down.count}`,
    kind: 'holdings_underwater',
    count: down.count,
    shortfall: down.shortfall,
    thresholdPercent: down.thresholdPercent,
    onlySymbol: down.count === 1 ? (down.symbols[0] ?? null) : null,
  };
}

function bigMover(input: PortfolioInsightInput): PortfolioInsightFact | null {
  let pick: Position | null = null;
  for (const position of input.positions) {
    const percent = position.dayChangePercent;
    if (percent == null || position.dayChange == null) continue;
    if (Math.abs(percent) < INSIGHT_RULES.moverPercent) continue;
    // The move that matters most is the largest in money, not in percent.
    if (!pick || Math.abs(position.dayChange) > Math.abs(pick.dayChange ?? 0)) pick = position;
  }
  if (!pick || pick.dayChange == null || pick.dayChangePercent == null) return null;
  return {
    id: `big_mover:${idPart(pick.id)}:${idPart(input.summary?.pricesAsOf ?? input.today)}`,
    kind: 'big_mover',
    symbol: pick.symbol,
    name: pick.name,
    percent: pick.dayChangePercent,
    amount: pick.dayChange,
    value: pick.value,
  };
}

/**
 * Every fact that holds right now, most important first: things that are
 * wrong (stale prices), then how the money is spread, then how it is doing.
 */
export function buildPortfolioInsightFacts(input: PortfolioInsightInput): PortfolioInsightFact[] {
  const sectorFacts = sectors(input);
  const ordered: (PortfolioInsightFact | null | undefined)[] = [
    pricesStale(input),
    concentration(input),
    sectorFacts.find((fact) => fact.kind === 'sector_concentration'),
    currencyExposure(input),
    underwater(input),
    bigMover(input),
    sectorFacts.find((fact) => fact.kind === 'sector_unclassified'),
  ];
  return ordered.filter((fact): fact is PortfolioInsightFact => fact != null);
}
