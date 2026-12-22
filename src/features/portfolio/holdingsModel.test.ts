import { describe, expect, it } from 'vitest';
import {
  NO_FILTERS,
  buildFacets,
  buildQuickLooks,
  buildRows,
  filterRows,
  groupRows,
  nextSort,
  resolveFilters,
  resolveGroupBy,
  sortRows,
  summarize,
  typeKey,
  UNCLASSIFIED_KEY,
} from '@/features/portfolio/holdingsModel';
import { SAMPLE, makeHolding, testConvert } from '@/features/portfolio/holdingsTestData';

const rows = buildRows(SAMPLE, 'CAD', testConvert);
const facets = buildFacets(rows);

describe('buildRows', () => {
  it('converts each holding into the display currency and computes shares of the total', () => {
    // CAD 4000 + USD 800 (=1000 CAD) + CAD 1000 + INR 160000 (=2500 CAD) = 8500 CAD
    expect(rows.map((row) => row.valueBase)).toEqual([4000, 1000, 1000, 2500]);
    expect(rows.reduce((sum, row) => sum + row.share, 0)).toBeCloseTo(100);
    expect(rows[0]?.share).toBeCloseTo((4000 / 8500) * 100);
    expect(rows[1]?.gainBase).toBeCloseTo(-250);
    expect(rows[1]?.gainPercent).toBeCloseTo(-20);
  });

  it('gives the same symbol in two accounts different ids', () => {
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
  });

  it('names accounts from institution and account, falling back to the broker', () => {
    expect(rows.map((row) => row.account.label)).toEqual([
      'North Broker · TFSA',
      'North Broker · RRSP',
      'South Broker',
      'Kite',
    ]);
  });

  it('derives the day percentage from the day change and leaves it null when unknown', () => {
    expect(rows[0]?.dayPercent).toBeCloseTo((40 / 3960) * 100);
    expect(rows[2]?.dayPercent).toBeNull();
    expect(rows[2]?.dayChangeBase).toBeNull();
  });

  it('handles null and empty input', () => {
    expect(buildRows(null, 'CAD', testConvert)).toEqual([]);
    expect(buildRows([], 'CAD', testConvert)).toEqual([]);
  });
});

describe('buildFacets', () => {
  it('lists whatever the data carries, largest first', () => {
    expect(facets.accounts.map((f) => f.label)).toEqual(['North Broker · TFSA', 'Kite', 'North Broker · RRSP', 'South Broker']);
    expect(facets.sectors.map((f) => [f.label, f.count])).toEqual([['Technology', 2], ['Unclassified', 1], ['Energy', 1]]);
    expect(facets.currencies.map((f) => f.key)).toEqual(['CAD', 'INR', 'USD']);
    expect(facets.types.map((f) => f.key)).toEqual(['stock', 'etf']);
  });

  it('reports dimensions the data does not have', () => {
    const plain = buildFacets(buildRows([makeHolding({ symbol: 'X' })], 'CAD', testConvert));
    expect(plain).toMatchObject({ hasSectors: false, hasTypes: false, hasDayChange: false, sectors: [], types: [] });
  });

  it('copes with a sector or institution it has never seen', () => {
    const odd = buildRows([makeHolding({ symbol: 'Z', sector: 'Quantum Farming', institutionName: 'Brand New Bank' })], 'CAD', testConvert);
    expect(buildFacets(odd).sectors[0]?.label).toBe('Quantum Farming');
    expect(groupRows(odd, 'sector')[0]?.label).toBe('Quantum Farming');
    expect(groupRows(odd, 'account')[0]?.institution).toBe('Brand New Bank');
  });
});

describe('filters', () => {
  const apply = (filters: Partial<typeof NO_FILTERS>) =>
    filterRows(rows, resolveFilters({ ...NO_FILTERS, ...filters }, rows, facets), facets).map((row) => row.id);

  it('searches symbol and company name', () => {
    expect(apply({ q: 'index' })).toHaveLength(1);
    expect(apply({ q: 'aaa' })).toHaveLength(2);
    expect(apply({ q: 'zzz' })).toHaveLength(0);
  });

  it('matches sector, currency and type without regard to case or plural', () => {
    expect(apply({ sector: 'technology' })).toHaveLength(2);
    expect(apply({ sector: UNCLASSIFIED_KEY })).toHaveLength(1);
    expect(apply({ currency: 'usd' })).toHaveLength(1);
    expect(apply({ type: 'ETF' })).toHaveLength(1);
    expect(apply({ type: 'stock' })).toHaveLength(3);
    expect(typeKey('ETFs')).toBe(typeKey('etf'));
  });

  it('matches an account by full label, institution, account name or broker', () => {
    expect(apply({ account: 'north broker · tfsa' })).toHaveLength(1);
    expect(apply({ account: 'North Broker' })).toHaveLength(2);
    expect(apply({ account: 'RRSP' })).toHaveLength(1);
    expect(apply({ account: 'kite' })).toHaveLength(1);
  });

  it('ignores values that match nothing instead of emptying the list', () => {
    const resolved = resolveFilters(
      { ...NO_FILTERS, sector: 'Nope', account: 'Nowhere', currency: 'XXX', type: 'Unicorn' },
      rows,
      facets,
    );
    expect(resolved).toEqual(NO_FILTERS);
    expect(apply({ sector: 'Nope', currency: 'XXX' })).toHaveLength(rows.length);
  });

  it('ignores a sector filter when no holding has a sector', () => {
    const plainRows = buildRows([makeHolding({ symbol: 'X' })], 'CAD', testConvert);
    const plainFacets = buildFacets(plainRows);
    expect(resolveFilters({ ...NO_FILTERS, sector: UNCLASSIFIED_KEY, look: 'nosector' }, plainRows, plainFacets)).toEqual(NO_FILTERS);
    expect(resolveGroupBy('sector', plainFacets)).toBe('account');
    expect(resolveGroupBy('type', plainFacets)).toBe('account');
    expect(resolveGroupBy('currency', plainFacets)).toBe('currency');
  });

  it('builds quick looks with counts and applies them', () => {
    const looks = Object.fromEntries(buildQuickLooks(rows, facets).map((look) => [look.id, look.count]));
    expect(looks).toEqual({ down10: 1, over5: 4, multi: 2, nosector: 1, uptoday: 1 });
    expect(apply({ look: 'multi' })).toHaveLength(2);
    expect(apply({ look: 'down10' })).toHaveLength(1);
  });
});

describe('sort and groups', () => {
  it('sorts by any column and keeps ties stable', () => {
    expect(sortRows(rows, { column: 'value', direction: 'desc' }).map((r) => r.valueBase)).toEqual([4000, 2500, 1000, 1000]);
    expect(sortRows(rows, { column: 'symbol', direction: 'asc' }).map((r) => r.symbol)).toEqual(['AAA', 'AAA', 'BBB', 'FND']);
    expect(sortRows(rows, { column: 'gainPercent', direction: 'asc' })[0]?.symbol).toBe('BBB');
    expect(sortRows(rows, { column: 'today', direction: 'desc' })[0]?.dayPercent).toBeGreaterThan(0);
  });

  it('flips direction on the same column and starts naturally on a new one', () => {
    expect(nextSort({ column: 'value', direction: 'desc' }, 'value')).toEqual({ column: 'value', direction: 'asc' });
    expect(nextSort({ column: 'value', direction: 'desc' }, 'symbol')).toEqual({ column: 'symbol', direction: 'asc' });
    expect(nextSort({ column: 'symbol', direction: 'asc' }, 'gain')).toEqual({ column: 'gain', direction: 'desc' });
  });

  it('groups with subtotals, largest group first', () => {
    const bySector = groupRows(rows, 'sector');
    expect(bySector.map((g) => [g.label, g.count, g.valueBase])).toEqual([
      ['Technology', 2, 5000],
      ['Unclassified', 1, 2500],
      ['Energy', 1, 1000],
    ]);
    expect(bySector[0]?.gainBase).toBe(3500);
    expect(bySector[0]?.gainPercent).toBeCloseTo((3500 / 1500) * 100);
    expect(bySector[0]?.share).toBeCloseTo((5000 / 8500) * 100);
    const byAccount = groupRows(rows, 'account');
    expect(byAccount[0]).toMatchObject({ label: 'North Broker · TFSA', institution: 'North Broker', currencies: ['CAD'] });
    expect(groupRows(rows, 'none')).toHaveLength(1);
    expect(groupRows(rows, 'currency').map((g) => g.key)).toEqual(['CAD', 'INR', 'USD']);
  });

  it('only counts day change for holdings that have one', () => {
    const tech = groupRows(rows, 'sector')[0];
    expect(tech?.dayChangeBase).toBe(40);
    expect(tech?.dayPercent).toBeCloseTo((40 / 3960) * 100);
    expect(groupRows(rows, 'sector')[1]?.dayPercent).toBeNull();
  });

  it('summarises the rows on screen', () => {
    const summary = summarize(rows);
    expect(summary).toMatchObject({ count: 4, valueBase: 8500, accounts: 4, up: 1, down: 1, flat: 0 });
    // AAA sits in two accounts: its share is both together, as on the Overview.
    expect(summary.biggest?.symbol).toBe('AAA');
    expect(summary.biggest?.share).toBeCloseTo((5000 / 8500) * 100);
    expect(summary.topCount).toBe(3);
    expect(summary.topFiveShare).toBeCloseTo(100);
    // A filtered view keeps shares "of everything".
    const filtered = summarize(rows.filter((row) => row.symbol !== 'AAA'));
    expect(filtered.topCount).toBe(2);
    expect(filtered.topFiveShare).toBeCloseTo((3500 / 8500) * 100);
    expect(summarize([])).toMatchObject({ count: 0, valueBase: 0, biggest: null, dayChangeBase: null });
  });
});
