/**
 * The review fixes in the Holdings model: fund headlines, unknown cost,
 * account labels, account type grouping, wider search, sort and pages.
 */
import { describe, expect, it } from 'vitest';
import Papa from 'papaparse';
import {
  accountOf,
  buildFacets,
  buildRows,
  filterRows,
  groupedRowCount,
  groupRows,
  NO_FILTERS,
  normKey,
  pageOfGroups,
  resolveFilters,
  resolveGroupBy,
  rowLot,
  sortRows,
  summarize,
  titleOf,
  totalsOf,
} from '@/features/portfolio/holdingsModel';
import { holdingsCsv } from '@/features/portfolio/exportHoldingsCsv';
import { holdingMetrics } from '@/features/portfolio/holdingMetrics';
import { makeHolding, testConvert } from '@/features/portfolio/holdingsTestData';
import { rowTexts, quantityText, COST_UNKNOWN } from '@/features/portfolio/holdingsRowText';
import type { Holding } from '@/types/portfolio';

/** A holding as the newer API sends it when the cost is unknown. */
const unknown = (partial: Partial<Holding> & { symbol: string }): Holding =>
  ({
    ...makeHolding(partial),
    costKnown: false,
    averagePurchasePrice: null,
    totalInvested: null,
    pnl: null,
    pnlPercent: null,
    ...partial,
  }) as unknown as Holding;

const HOLDINGS: Holding[] = [
  makeHolding({ symbol: 'UP', totalInvested: 1000, currentValue: 1500, pnl: 500, costKnown: true, institutionName: 'First Broker', accountType: 'tfsa', priceKey: 'sec_1', assetType: 'stock', sector: 'information_technology' }),
  makeHolding({ symbol: 'DOWN', totalInvested: 1000, currentValue: 700, pnl: -300, costKnown: true, institutionName: 'First Broker', accountType: 'tfsa', priceKey: 'sec_2', assetType: 'etf' }),
  unknown({ symbol: 'MF:700100', displaySymbol: 'Amber Flexi Cap Fund', symbolIsSynthetic: true, name: 'Amber Flexi Cap Fund - Direct Plan - Growth Option', companyName: 'Amber Flexi Cap Fund - Direct Plan - Growth Option', currentValue: 5000, institutionName: 'mutual Funds', broker: 'cas', accountType: 'mutual_fund_folio', priceKey: null, assetType: 'mutual_fund' }),
  unknown({ symbol: 'NOCOST', currentValue: 900, broker: 'cdsl', institutionName: undefined, accountType: null, priceKey: 'sec_4', assetType: 'stock' }),
  makeHolding({ symbol: 'HAND', totalInvested: 200, currentValue: 200, pnl: 0, costKnown: true, broker: 'manual', accountType: 'manual', priceKey: null }),
];
const rows = buildRows(HOLDINGS, 'CAD', testConvert);
const facets = buildFacets(rows);
const by = (symbol: string) => rows.find((row) => row.symbol === symbol)!;

describe('fund headlines', () => {
  it('shows displaySymbol as the headline and the name under it, keeping the API symbol as the id', () => {
    const fund = by('MF:700100');
    expect(fund.title).toBe('Amber Flexi Cap Fund');
    expect(fund.subtitle).toBe('Amber Flexi Cap Fund - Direct Plan - Growth Option');
    expect(fund.symbol).toBe('MF:700100');
    expect(by('UP').title).toBe('UP');
    expect(summarize(rows).biggest).toMatchObject({ symbol: 'MF:700100', title: 'Amber Flexi Cap Fund' });
    expect(titleOf(rows, 'MF:700100')).toBe('Amber Flexi Cap Fund');
    expect(titleOf(rows, 'GONE')).toBe('GONE');
  });

  it('never shows an internal code as the headline on an older response either', () => {
    const [old] = buildRows([makeHolding({ symbol: 'MF:123456', companyName: 'Birch Index Tracker Fund - Direct' })], 'CAD', testConvert);
    expect(old?.title).toBe('Birch Index Tracker Fund');
    const [bare] = buildRows([makeHolding({ symbol: 'MF:123456', companyName: undefined })], 'CAD', testConvert);
    expect(bare?.title).toBe('123456');
  });
});

describe('unknown cost', () => {
  it('has no cost, no gain and no gain percent: never zero', () => {
    const row = by('NOCOST');
    expect(row.costKnown).toBe(false);
    expect([row.cost, row.gain, row.costBase, row.gainBase, row.gainPercent]).toEqual([null, null, null, null, null]);
    expect(rowLot(row)).toMatchObject({ cost: null, gain: null });
    expect(rowTexts(row, 'CAD').gain).toEqual([COST_UNKNOWN, '']);
    expect(rowTexts(row, 'CAD').price[1]).toBe('avg –');
    // A known cost with no gain is a real zero.
    expect(by('HAND').gainBase).toBe(0);
    expect(rowTexts(by('HAND'), 'CAD').gain[0]).toBe('C$0');
  });

  it('uses the gain the API sends, and never works one out for an unknown cost', () => {
    // The API's pnl (40) is not value minus cost (50): the API wins, as on the Overview.
    expect(holdingMetrics(makeHolding({ symbol: 'X', totalInvested: 100, currentValue: 150, pnl: 40 })).gainLoss).toBe(40);
    expect(holdingMetrics(makeHolding({ symbol: 'X', totalInvested: 100, currentValue: 150 })).gainLoss).toBe(50);
    const nothing = holdingMetrics(unknown({ symbol: 'X', currentValue: 150 }));
    expect(nothing).toMatchObject({ currentValue: 150, totalCost: null, gainLoss: null, gainLossPercent: null, costKnown: false });
    // An older server stores an unknown cost as an average of 0 with no amount invested.
    const legacy = holdingMetrics({ shares: 4, averagePurchasePrice: 0, totalInvested: null, currentValue: 80 });
    expect(legacy.costKnown).toBe(false);
    // costKnown false wins even when numbers are present.
    expect(holdingMetrics({ ...makeHolding({ symbol: 'X' }), costKnown: false }).gainLoss).toBeNull();
  });

  it('leaves those holdings out of both sides of every gain total and counts them', () => {
    const totals = totalsOf(rows);
    expect(totals.valueBase).toBe(1500 + 700 + 5000 + 900 + 200);
    expect(totals.costBase).toBe(2200);
    expect(totals.gainBase).toBe(200);
    expect(totals.gainPercent).toBeCloseTo((200 / 2200) * 100);
    expect(totals.costUnknown).toBe(2);

    const onlyUnknown = totalsOf([by('NOCOST')]);
    expect(onlyUnknown).toMatchObject({ gainBase: 0, gainPercent: null, costUnknown: 1, count: 1 });

    const groups = groupRows(rows, 'account');
    const funds = groups.find((group) => group.label === 'Mutual Funds')!;
    expect(funds).toMatchObject({ costUnknown: 1, count: 1, gainPercent: null });
  });

  it('sorts unknown gain last in both directions', () => {
    const order = (direction: 'asc' | 'desc', column: 'gain' | 'gainPercent' | 'avgCost' = 'gain') =>
      sortRows(rows, { column, direction }).map((row) => row.symbol);
    expect(order('desc')).toEqual(['UP', 'HAND', 'DOWN', 'MF:700100', 'NOCOST']);
    expect(order('asc')).toEqual(['DOWN', 'HAND', 'UP', 'MF:700100', 'NOCOST']);
    expect(order('desc', 'gainPercent').slice(-2)).toEqual(['MF:700100', 'NOCOST']);
    expect(order('asc', 'gainPercent').slice(-2)).toEqual(['MF:700100', 'NOCOST']);
    expect(order('asc', 'avgCost').slice(-2)).toEqual(['MF:700100', 'NOCOST']);
  });

  it('sorts a missing day change last in both directions', () => {
    const list = buildRows(
      [
        makeHolding({ symbol: 'A', dayChangePercent: 1, dayChange: 1 }),
        makeHolding({ symbol: 'B' }),
        makeHolding({ symbol: 'C', dayChangePercent: -2, dayChange: -2 }),
      ],
      'CAD',
      testConvert,
    );
    expect(sortRows(list, { column: 'today', direction: 'desc' }).map((row) => row.symbol)).toEqual(['A', 'C', 'B']);
    expect(sortRows(list, { column: 'today', direction: 'asc' }).map((row) => row.symbol)).toEqual(['C', 'A', 'B']);
  });

  it('leaves the cost and gain cells of the CSV empty', () => {
    const parsed = Papa.parse<Record<string, string>>(holdingsCsv(rows, 'CAD'), { header: true }).data;
    const csv = (symbol: string) => parsed.find((line) => line.Symbol === symbol)!;
    expect(csv('NOCOST')['Avg cost']).toBe('');
    expect(csv('NOCOST')['Cost (CAD)']).toBe('');
    expect(csv('NOCOST')['Gain (CAD)']).toBe('');
    expect(csv('NOCOST')['Gain %']).toBe('');
    expect(csv('NOCOST')['Value (CAD)']).toBe('900');
    expect(csv('UP')['Gain (CAD)']).toBe('500');
    expect(csv('HAND')['Gain (CAD)']).toBe('0');
    expect(csv('MF:700100').Company).toBe('Amber Flexi Cap Fund - Direct Plan - Growth Option');
    expect(csv('MF:700100')['Account type']).toBe('Mutual Fund Folio');
  });
});

describe('accounts and account types', () => {
  it('labels an account from what is on record, never a made-up "Manual" institution', () => {
    expect(by('HAND').account.label).toBe('Added by hand');
    expect(by('NOCOST').account.label).toBe('CDSL');
    expect(by('MF:700100').account.label).toBe('Mutual Funds');
    expect(accountOf(makeHolding({ symbol: 'Z', broker: undefined, accountType: null })).label).toBe('Other accounts');
    expect(accountOf(makeHolding({ symbol: 'Z', broker: undefined, accountType: 'rrsp' })).label).toBe('RRSP');
    expect(rows.some((row) => row.account.label === 'Manual')).toBe(false);
  });

  it('offers grouping by account type only when the API sends the field', () => {
    expect(facets.hasAccountTypes).toBe(true);
    expect(resolveGroupBy('accountType', facets)).toBe('accountType');
    const groups = groupRows(rows, 'accountType');
    expect(groups.map((group) => [group.label, group.count])).toEqual([
      ['Mutual Fund Folio', 1],
      ['TFSA', 2],
      ['Other accounts', 1],
      ['Added by hand', 1],
    ]);

    const older = buildFacets(buildRows([makeHolding({ symbol: 'A' }), makeHolding({ symbol: 'B' })], 'CAD', testConvert));
    expect(older.hasAccountTypes).toBe(false);
    expect(resolveGroupBy('accountType', older)).toBe('account');
  });
});

describe('labels and search', () => {
  it('turns raw type and sector keys into labels, and still matches the raw key in a link', () => {
    expect(facets.types.map((facet) => facet.label).sort()).toEqual(['ETF', 'Mutual Fund', 'Stock', 'Unclassified']);
    expect(by('UP').sector).toBe('Information Technology');
    expect(normKey('mutual_fund')).toBe(normKey('Mutual Fund'));
    for (const type of ['mutual_fund', 'Mutual Fund', 'MUTUAL-FUNDS']) {
      const filters = resolveFilters({ ...NO_FILTERS, type }, rows, facets);
      expect(filterRows(rows, filters, facets).map((row) => row.symbol)).toEqual(['MF:700100']);
    }
    const sector = resolveFilters({ ...NO_FILTERS, sector: 'information_technology' }, rows, facets);
    expect(filterRows(rows, sector, facets).map((row) => row.symbol)).toEqual(['UP']);
  });

  it('searches the headline, the API symbol, the name, the institution and the account', () => {
    const find = (q: string) => filterRows(rows, { ...NO_FILTERS, q }, facets).map((row) => row.symbol);
    expect(find('amber flexi')).toEqual(['MF:700100']); // displaySymbol
    expect(find('700100')).toEqual(['MF:700100']); // raw symbol
    expect(find('growth option')).toEqual(['MF:700100']); // name
    expect(find('first broker')).toEqual(['UP', 'DOWN']); // institution
    expect(find('cdsl')).toEqual(['NOCOST']); // broker
    expect(find('added by hand')).toEqual(['HAND']); // account
    expect(find('tfsa')).toEqual(['UP', 'DOWN']); // account type
    expect(find('zzz')).toEqual([]);
  });
});

describe('quantities', () => {
  it('prints fund units and large quantities in full, the same in every locale', () => {
    expect(quantityText(13780.723)).toBe('13,780.723');
    expect(quantityText(1250000)).toBe('1,250,000');
    expect(quantityText(0.00051)).toBe('0.0005');
    expect(quantityText(Number.NaN)).toBe('0');
  });
});

describe('pages over grouped rows', () => {
  const many = buildRows(
    [
      ...Array.from({ length: 30 }, (_, i) => makeHolding({ symbol: `A${i}`, currentValue: 1000 - i, institutionName: 'Big' })),
      ...Array.from({ length: 12 }, (_, i) => makeHolding({ symbol: `B${i}`, currentValue: 100 - i, institutionName: 'Mid' })),
      ...Array.from({ length: 3 }, (_, i) => makeHolding({ symbol: `C${i}`, currentValue: 10 - i, institutionName: 'Small' })),
    ],
    'CAD',
    testConvert,
  );
  const groups = groupRows(sortRows(many, { column: 'value', direction: 'desc' }), 'account');

  it('pages the list as one, group after group', () => {
    expect(groupedRowCount(groups)).toBe(45);
    const first = pageOfGroups(groups, 1, 25);
    expect(first.map((group) => [group.label, group.rows.length])).toEqual([['Big', 25]]);
    expect(first[0]?.shown).toEqual({ from: 1, to: 25 });

    const second = pageOfGroups(groups, 26, 45);
    expect(second.map((group) => [group.label, group.rows.length])).toEqual([
      ['Big', 5],
      ['Mid', 12],
      ['Small', 3],
    ]);
    expect(second[0]?.shown).toEqual({ from: 26, to: 30 });
    expect(second[0]?.rows[0]?.symbol).toBe('A25');
    // A group that is whole on the page is the group itself, with no "rows x to y" note.
    expect(second[1]).toBe(groups[1]);
    expect(second[1]?.shown).toBeUndefined();
  });

  it('keeps whole-group totals on a partly shown group', () => {
    const [partial] = pageOfGroups(groups, 26, 45);
    expect(partial?.count).toBe(30);
    expect(partial?.valueBase).toBe(groups[0]?.valueBase);
  });

  it('never loses or repeats a row across the pages', () => {
    for (const size of [1, 7, 25, 50, 100]) {
      const seen: string[] = [];
      for (let from = 1; from <= 45; from += size) {
        for (const group of pageOfGroups(groups, from, Math.min(45, from + size - 1))) {
          seen.push(...group.rows.map((row) => row.id));
        }
      }
      expect(seen).toEqual(groups.flatMap((group) => group.rows.map((row) => row.id)));
    }
    expect(pageOfGroups(groups, 0, 0)).toEqual([]);
  });
});
