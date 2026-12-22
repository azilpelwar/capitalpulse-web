import { describe, expect, it } from 'vitest';
import { buildRows } from '@/features/portfolio/holdingsModel';
import { makeHolding, testConvert } from '@/features/portfolio/holdingsTestData';
import {
  askAboutQuestion,
  priceChartGeometry,
  rowsOfSecurity,
  securityKeyOf,
  summarizeSecurity,
  usableLinks,
} from '@/features/portfolio/securityDetails';
import type { Holding } from '@/types/portfolio';

const rowsOf = (holdings: Holding[]) => buildRows(holdings, 'CAD', testConvert);

describe('summarizeSecurity', () => {
  const holdings = [
    makeHolding({ symbol: 'AAA', shares: 10, totalInvested: 1000, currentValue: 1500, currentPrice: 150, institutionName: 'North Broker', accountName: 'TFSA', dayChange: 15, securityKey: 'sec_1' }),
    makeHolding({ symbol: 'AAA', shares: 30, totalInvested: 6000, currentValue: 4500, currentPrice: 150, institutionName: 'South Broker', securityKey: 'sec_1' }),
    makeHolding({ symbol: 'BBB', shares: 5, totalInvested: 500, currentValue: 4000, securityKey: 'sec_2' }),
  ];

  it('adds up one security across accounts', () => {
    const rows = rowsOf(holdings);
    const details = summarizeSecurity(rowsOfSecurity(rows, 'sec_1'));
    expect(details).toMatchObject({
      key: 'sec_1',
      title: 'AAA',
      shares: 40,
      valueBase: 6000,
      price: 150,
      costKnown: true,
      // 7,000 paid for 40 shares.
      averageCost: 175,
      gainBase: -1000,
      dayChangeBase: 15,
    });
    expect(details?.gainPercent).toBeCloseTo(-14.2857, 3);
    expect(details?.share).toBeCloseTo(60, 5);
    // Largest account first.
    expect(details?.accounts.map((account) => [account.label, account.shares])).toEqual([
      ['South Broker', 30],
      ['North Broker · TFSA', 10],
    ]);
  });

  it('gives no cost and no gain when any part of the position has no cost on record', () => {
    const rows = rowsOf([
      holdings[0] as Holding,
      { ...(holdings[1] as Holding), costKnown: false },
    ]);
    const details = summarizeSecurity(rows);
    expect(details).toMatchObject({ costKnown: false, averageCost: null, gainBase: null, gainPercent: null, valueBase: 6000 });
    expect(details?.costMissing.map((row) => row.account.label)).toEqual(['South Broker']);
  });

  it('falls back to symbol and currency where the server sends no security key', () => {
    const rows = rowsOf([
      makeHolding({ symbol: 'AAA', currency: 'CAD', institutionName: 'North Broker' }),
      makeHolding({ symbol: 'AAA', currency: 'USD', institutionName: 'North Broker' }),
      makeHolding({ symbol: 'aaa', currency: 'CAD', institutionName: 'South Broker' }),
    ]);
    const first = rows[0];
    if (!first) throw new Error('no rows');
    expect(rowsOfSecurity(rows, securityKeyOf(first))).toHaveLength(2);
  });

  it('is null for no rows', () => {
    expect(summarizeSecurity([])).toBeNull();
    expect(rowsOfSecurity(rowsOf(holdings), null)).toEqual([]);
  });

  it('takes the links the server sent, whatever the sites are', () => {
    const quoteLinks = [
      { id: 'one', label: 'Site One', url: 'https://one.example/q/AAA' },
      { id: 'two', label: 'Site Two', url: 'https://two.example/AAA' },
    ];
    const rows = rowsOf([makeHolding({ symbol: 'AAA' }), makeHolding({ symbol: 'AAA', institutionName: 'South Broker', quoteLinks })]);
    expect(summarizeSecurity(rows)?.links).toEqual(quoteLinks);
    expect(summarizeSecurity(rowsOf([makeHolding({ symbol: 'AAA' })]))?.links).toEqual([]);
  });
});

describe('usableLinks', () => {
  it('keeps only named https links, once each', () => {
    const good = { id: 'a', label: 'A', url: 'https://a.example/x' };
    expect(
      usableLinks([
        good,
        { ...good },
        { id: 'b', label: 'B', url: 'http://b.example' },
        { id: 'c', label: 'C', url: 'javascript:alert(1)' },
        { id: 'd', label: ' ', url: 'https://d.example' },
        null as never,
      ]),
    ).toEqual([good]);
    expect(usableLinks(undefined)).toEqual([]);
    expect(usableLinks('nope' as never)).toEqual([]);
  });
});

describe('askAboutQuestion', () => {
  it('names the holding and carries no amounts', () => {
    expect(askAboutQuestion({ title: 'AAA', name: 'AAA Corp' })).toBe('What should I know about my AAA (AAA Corp) position?');
    expect(askAboutQuestion({ title: 'Index Fund', name: 'Index Fund' })).toBe('What should I know about my Index Fund position?');
  });
});

describe('priceChartGeometry', () => {
  it('draws the cost inside the scale when it is near the prices', () => {
    const chart = priceChartGeometry([100, 120, 110], 90, 200, 100, 0);
    expect(chart?.costOff).toBeNull();
    // The cost is the lowest value on the scale: the bottom of the box.
    expect(chart?.costY).toBe(100);
    expect(chart?.min).toBe(90);
    expect(chart?.path.startsWith('M0,')).toBe(true);
    expect(chart?.last.x).toBe(200);
  });

  it('leaves a far-off cost out of the scale and says which side it is on', () => {
    expect(priceChartGeometry([100, 120, 110], 10, 200, 100)).toMatchObject({ costY: null, costOff: 'below', min: 100, max: 120 });
    expect(priceChartGeometry([100, 120, 110], 500, 200, 100)).toMatchObject({ costY: null, costOff: 'above' });
  });

  it('draws no cost line without a cost, and nothing for fewer than two prices', () => {
    expect(priceChartGeometry([100, 120], null, 200, 100)).toMatchObject({ costY: null, costOff: null });
    expect(priceChartGeometry([100], 90, 200, 100)).toBeNull();
    // A level price still gets a line.
    expect(priceChartGeometry([50, 50, 50], null, 200, 100)?.path).toContain('L');
  });
});
