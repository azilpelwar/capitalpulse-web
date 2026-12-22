import { describe, expect, it } from 'vitest';
import { MANY_HOLDINGS } from '@/dev/fixtures/manyHoldings';
import { buildLots, buildPositions, type OverviewHolding } from '@/features/overview/overviewModel';
import { concentrationOf, costStanding, holdingsDown } from '@/lib/portfolio/portfolioStats';

const same = (amount: number) => amount;
const holdings = MANY_HOLDINGS as OverviewHolding[];

/** The preview data must keep reproducing the conditions the review found. */
describe('many-holdings preview data', () => {
  const lots = buildLots(holdings, 'USD', same);
  const numbers = concentrationOf(lots);

  it('has about 190 holdings, fewer securities, and a long tail', () => {
    expect(numbers.holdings).toBeGreaterThanOrEqual(180);
    expect(numbers.securities).toBeLessThan(numbers.holdings - 20);
    const positions = buildPositions(holdings, 'USD', same);
    expect(positions.filter((p) => p.share < 0.5).length).toBeGreaterThan(80);
  });

  it('has raw keys, missing account types, hand-entered holdings and unknown cost', () => {
    expect(holdings.some((h) => h.assetType === 'mutual_fund')).toBe(true);
    expect(holdings.some((h) => h.broker === 'cdsl' && !h.institutionName)).toBe(true);
    expect(holdings.some((h) => h.accountType === null)).toBe(true);
    expect(holdings.some((h) => h.accountType === 'manual')).toBe(true);
    expect(costStanding(lots).unknown).toBeGreaterThan(3);
    expect(holdings.some((h) => (h.companyName ?? '').length > 45)).toBe(true);
  });

  it('has holdings down more than 10% that a merged count would miss', () => {
    const perHolding = holdingsDown(lots).count;
    const merged = buildPositions(holdings, 'USD', same).filter((p) => p.pnlPercent != null && p.pnlPercent <= -10).length;
    expect(perHolding).toBeGreaterThan(merged);
  });
});
