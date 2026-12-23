import { describe, expect, it } from 'vitest';
import { buildRows } from '@/features/portfolio/holdingsModel';
import { makeHolding, testConvert } from '@/features/portfolio/holdingsTestData';
import {
  askAboutQuestion,
  costPlacement,
  pricePoints,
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

describe('pricePoints', () => {
  it('pairs each close with its date, oldest first', () => {
    expect(pricePoints([10, 11], ['2026-01-01', '2026-01-02'])).toEqual([
      { time: '2026-01-01', value: 10 },
      { time: '2026-01-02', value: 11 },
    ]);
  });

  it('leaves out what the chart cannot place: no date, a repeated or earlier day, not a number', () => {
    expect(pricePoints([10, 11, 12, NaN, 14], ['2026-01-02', '2026-01-02', '2026-01-01', '2026-01-05', ''])).toEqual([
      { time: '2026-01-02', value: 10 },
    ]);
    // An older server sends no dates: nothing to place.
    expect(pricePoints([10, 11], undefined)).toEqual([]);
  });
});

describe('costPlacement', () => {
  it('draws the cost when it is near the prices', () => {
    expect(costPlacement([100, 120, 110], 90)).toBe('in');
    expect(costPlacement([100, 120, 110], 115)).toBe('in');
  });

  it('says which side a far-off cost is on', () => {
    expect(costPlacement([100, 120, 110], 10)).toBe('below');
    expect(costPlacement([100, 120, 110], 500)).toBe('above');
  });

  it('is null without a cost or with fewer than two prices', () => {
    expect(costPlacement([100, 120], null)).toBeNull();
    expect(costPlacement([100], 90)).toBeNull();
    expect(costPlacement([100, 120], 0)).toBeNull();
  });
});
