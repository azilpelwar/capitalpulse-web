import { describe, expect, it } from 'vitest';
import {
  concentrationOf,
  costStanding,
  gainPercentOf,
  gainTotals,
  holdingMoney,
  holdingsDown,
  isDownMoreThan,
  mergeSecurities,
  type Lot,
} from './portfolioStats';

const lot = (symbol: string, value: number, cost: number | null, currency = 'USD'): Lot => ({
  symbol,
  currency,
  value,
  cost,
  gain: cost == null ? null : value - cost,
});

describe('mergeSecurities', () => {
  it('adds up the same symbol and currency across accounts, largest first', () => {
    const merged = mergeSecurities([lot('AAA', 100, 80), lot('BBB', 250, 200), lot('aaa', 200, 150)]);
    expect(merged.map((s) => [s.symbol, s.value, s.lots])).toEqual([
      ['AAA', 300, 2],
      ['BBB', 250, 1],
    ]);
    expect(merged[0]?.share).toBeCloseTo((300 / 550) * 100);
    expect(merged[0]?.gainPercent).toBeCloseTo((70 / 230) * 100);
  });

  it('keeps the same symbol in two currencies apart', () => {
    expect(mergeSecurities([lot('AAA', 100, 80, 'USD'), lot('AAA', 100, 80, 'CAD')])).toHaveLength(2);
  });

  it('takes gain only from the lots with a known cost', () => {
    const [merged] = mergeSecurities([lot('AAA', 100, 80), lot('AAA', 500, null)]);
    expect(merged?.value).toBe(600);
    expect(merged?.cost).toBe(80);
    expect(merged?.gain).toBe(20);
    const [unknown] = mergeSecurities([lot('ZZZ', 500, null)]);
    expect(unknown?.gain).toBeNull();
    expect(unknown?.gainPercent).toBeNull();
  });
});

describe('concentrationOf', () => {
  // Seven securities; the largest is split over two accounts.
  const lots = [
    lot('A', 150, 100),
    lot('A', 150, 100),
    lot('B', 200, 100),
    lot('C', 150, 100),
    lot('D', 120, 100),
    lot('E', 100, 100),
    lot('F', 80, 100),
    lot('G', 50, 100),
  ];

  it('counts holdings and securities separately', () => {
    const result = concentrationOf(lots);
    expect(result.holdings).toBe(8);
    expect(result.securities).toBe(7);
  });

  it('ranks merged securities, so a split position is still the largest', () => {
    const result = concentrationOf(lots);
    expect(result.largest?.symbol).toBe('A');
    expect(result.largest?.share).toBeCloseTo(30);
    expect(result.topCount).toBe(5);
    // A 300 + B 200 + C 150 + D 120 + E 100 of 1000.
    expect(result.topShare).toBeCloseTo(87);
  });

  it('uses the given total for a filtered view', () => {
    const result = concentrationOf(lots.slice(0, 3), { total: 1000 });
    expect(result.topCount).toBe(2);
    expect(result.topShare).toBeCloseTo(50);
  });

  it('is empty for no holdings', () => {
    expect(concentrationOf([])).toMatchObject({ holdings: 0, securities: 0, largest: null, topCount: 0, topShare: 0 });
  });
});

describe('cost standing and holdings down', () => {
  const lots = [
    lot('UP', 120, 100),
    lot('FLAT', 100, 100),
    lot('DOWN5', 95, 100),
    lot('DOWN10', 90, 100),
    lot('DOWN40', 60, 100),
    lot('DOWN40', 30, 50),
    lot('NOCOST', 400, null),
    lot('ZEROCOST', 10, 0),
  ];

  it('counts holdings above and below cost and leaves unknown cost out', () => {
    expect(costStanding(lots)).toEqual({ above: 2, below: 4, level: 1, unknown: 1 });
  });

  it('counts each holding at or past the threshold, worst first', () => {
    const down = holdingsDown(lots);
    expect(down.count).toBe(3);
    expect(down.symbols).toEqual(['DOWN40', 'DOWN10']);
    expect(down.shortfall).toBe(70);
    expect(down.items[0]?.gainPercent).toBe(-40);
  });

  it('never calls a holding with unknown or zero cost down or up', () => {
    expect(gainPercentOf(lot('X', 400, null))).toBeNull();
    expect(gainPercentOf(lot('X', 10, 0))).toBeNull();
    expect(isDownMoreThan(lot('X', 0, null))).toBe(false);
    expect(isDownMoreThan({ cost: 100, gain: -10 })).toBe(true);
    expect(isDownMoreThan({ cost: 100, gain: -9.99 })).toBe(false);
  });

  it('puts a holding exactly on the threshold on the same side whatever the float noise', () => {
    // 12.34 - 13.71 is -1.3700000000000010 in floating point; the API would send -1.37.
    const computed = { cost: 13.7, gain: 12.33 - 13.7 };
    const sent = { cost: 13.7, gain: -1.37 };
    expect(computed.gain).not.toBe(sent.gain);
    expect(gainPercentOf(computed)).toBe(gainPercentOf(sent));
    expect(isDownMoreThan(computed)).toBe(isDownMoreThan(sent));
    expect(isDownMoreThan({ cost: 100, gain: -10 + 1e-12 })).toBe(true);
  });

  it('totals gain over known cost only', () => {
    const totals = gainTotals([lot('A', 120, 100), lot('B', 400, null)]);
    expect(totals).toEqual({ gain: 20, cost: 100, percent: 20, unknown: 1 });
  });
});

describe('holdingMoney', () => {
  it('uses the gain the API sends and falls back to value minus cost', () => {
    expect(holdingMoney({ shares: 2, totalInvested: 100, currentValue: 150, pnl: 45 })).toEqual({
      value: 150,
      cost: 100,
      gain: 45,
      gainPercent: 45,
      costKnown: true,
    });
    expect(holdingMoney({ shares: 2, totalInvested: 100, currentValue: 150 }).gain).toBe(50);
    // No amount invested: shares times the average price.
    expect(holdingMoney({ shares: 4, averagePurchasePrice: 20, currentValue: 100 })).toMatchObject({ cost: 80, gain: 20 });
  });

  it('has no gain when the cost is unknown, however that is said', () => {
    const none = { cost: null, gain: null, gainPercent: null, costKnown: false };
    expect(holdingMoney({ shares: 2, currentValue: 150, costKnown: false, totalInvested: null, averagePurchasePrice: null, pnl: null })).toEqual({ value: 150, ...none });
    // costKnown false wins over numbers an older field still carries.
    expect(holdingMoney({ shares: 2, currentValue: 150, costKnown: false, totalInvested: 150, averagePurchasePrice: 75, pnl: 0 })).toEqual({ value: 150, ...none });
    // No cost fields at all.
    expect(holdingMoney({ shares: 2, currentValue: 150 })).toEqual({ value: 150, ...none });
    // An older server: unknown cost is stored as an average of 0 and no amount invested.
    expect(holdingMoney({ shares: 2, currentValue: 150, averagePurchasePrice: 0, totalInvested: null })).toEqual({ value: 150, ...none });
  });

  it('keeps a real zero', () => {
    // Bought at exactly today's price: a gain of 0, known.
    expect(holdingMoney({ shares: 1, totalInvested: 150, currentValue: 150, pnl: 0, costKnown: true })).toMatchObject({ gain: 0, gainPercent: 0, costKnown: true });
    // Received for nothing: the cost is a known 0, so there is a gain but no percentage.
    expect(holdingMoney({ shares: 1, totalInvested: 0, currentValue: 150 })).toMatchObject({ cost: 0, gain: 150, gainPercent: null, costKnown: true });
    expect(holdingMoney({ shares: 1, averagePurchasePrice: 0, totalInvested: null, currentValue: 150, costKnown: true })).toMatchObject({ cost: 0, costKnown: true });
  });

  it('values a holding from its price when the API sends no value', () => {
    expect(holdingMoney({ shares: 3, currentPrice: 10, totalInvested: 20 }).value).toBe(30);
    expect(holdingMoney({ shares: 3, totalInvested: 20 }).value).toBe(20);
    expect(holdingMoney({}).value).toBe(0);
  });
});
