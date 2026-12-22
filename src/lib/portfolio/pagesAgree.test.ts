/**
 * Overview and Holdings print some of the same numbers ("top 5", how many
 * holdings are down more than 10%). Both go through `portfolioStats`; this
 * test feeds the two pages' own models the same holdings and checks that the
 * numbers they would print are equal.
 */
import { describe, expect, it } from 'vitest';
import { buildLots, buildPositions, type OverviewHolding } from '@/features/overview/overviewModel';
import { buildPortfolioInsightFacts } from '@/features/overview/portfolioInsights';
import { buildFacets, buildQuickLooks, buildRows, summarize } from '@/features/portfolio/holdingsModel';
import { buildHoldingsInsights } from '@/features/portfolio/holdingsInsights';
import { concentrationOf } from '@/lib/portfolio/portfolioStats';
import type { Holding } from '@/types/portfolio';

// 1 USD = 1.25 CAD.
const convert = (amount: number, from: string, to: string) => {
  if (from === to) return amount;
  if (from === 'USD' && to === 'CAD') return amount * 1.25;
  if (from === 'CAD' && to === 'USD') return amount / 1.25;
  return amount;
};

const row = (symbol: string, value: number, invested: number, extra: Partial<Holding> = {}): Holding => ({
  symbol,
  shares: 1,
  averagePurchasePrice: invested,
  currency: 'CAD',
  totalInvested: invested,
  currentValue: value,
  pnl: value - invested,
  institutionName: 'First Broker',
  ...extra,
});

// Invented. BIG is split over two accounts (so it is the largest only when
// merged); DIP is down more than 10% in one account and merged with a lot that
// is not; NOCOST has no cost.
const HOLDINGS: Holding[] = [
  row('BIG', 900, 500),
  row('BIG', 900, 600, { institutionName: 'Second Broker' }),
  row('MID', 1200, 1000, { currency: 'USD' }),
  row('DIP', 400, 500),
  row('DIP', 700, 650, { institutionName: 'Second Broker' }),
  row('LOW', 300, 400),
  row('NOCOST', 800, 0, { costKnown: false, totalInvested: null as unknown as number, pnl: undefined }),
  ...Array.from({ length: 8 }, (_, index) => row(`S${index}`, 200 + index * 10, 190)),
];

describe('Overview and Holdings agree', () => {
  const rows = buildRows(HOLDINGS, 'CAD', convert);
  const summary = summarize(rows);
  const holdingsFacts = buildHoldingsInsights(rows, 'CAD');
  const looks = buildQuickLooks(rows, buildFacets(rows));

  const lots = buildLots(HOLDINGS as OverviewHolding[], 'CAD', convert);
  const positions = buildPositions(HOLDINGS as OverviewHolding[], 'CAD', convert);
  const numbers = concentrationOf(lots);
  const overviewFacts = buildPortfolioInsightFacts({ positions, lots, displayCurrency: 'CAD', today: '2026-01-01' });

  it('on the largest holding and the top 5 share', () => {
    expect(numbers.largest?.symbol).toBe('BIG');
    expect(summary.biggest?.symbol).toBe('BIG');
    expect(summary.biggest?.share).toBeCloseTo(numbers.largest?.share ?? -1);
    expect(summary.topCount).toBe(numbers.topCount);
    expect(summary.topFiveShare).toBeCloseTo(numbers.topShare);
    // The Overview's positions are the same securities.
    expect(positions[0]?.share).toBeCloseTo(numbers.largest?.share ?? -1);
    expect(positions.slice(0, 5).reduce((sum, p) => sum + p.share, 0)).toBeCloseTo(numbers.topShare);
  });

  it('on how many holdings there are', () => {
    expect(rows).toHaveLength(HOLDINGS.length);
    expect(numbers.holdings).toBe(HOLDINGS.length);
    expect(numbers.securities).toBe(positions.length);
    expect(numbers.securities).toBe(HOLDINGS.length - 2);
  });

  it('on how many holdings are down more than 10%', () => {
    const overview = overviewFacts.find((fact) => fact.kind === 'holdings_underwater');
    const holdings = holdingsFacts.find((fact) => fact.kind === 'holdings_below_cost');
    const look = looks.find((candidate) => candidate.id === 'down10');
    // DIP in the first account (-20%) and LOW (-25%). Not NOCOST, not the merged DIP.
    expect(overview && overview.kind === 'holdings_underwater' ? overview.count : null).toBe(2);
    expect(holdings && holdings.kind === 'holdings_below_cost' ? holdings.count : null).toBe(2);
    expect(look?.count).toBe(2);
    expect(overview && overview.kind === 'holdings_underwater' ? overview.shortfall : null).toBeCloseTo(
      holdings && holdings.kind === 'holdings_below_cost' ? holdings.lossBase : -1,
    );
  });
});
