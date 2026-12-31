import { describe, expect, it } from 'vitest';
import { buildTrend, defaultTrendUnit, lateStatements, noComparison, otherHoles, percent, percents, splitIncome, trendUnits } from '@/features/spending/overviewMath';
import type { StatementHole } from '@/features/spending/periodContract';
import { makePeriod } from '@/features/spending/periodTestFixtures';
import { lastYearSelection, viewFromPeriod, wholeYear } from '@/features/spending/spendingView';

const hole = (kind: string, from: string, to: string): StatementHole => ({ accountId: 'a', label: 'Example Bank', kind, from, to });

describe('overviewMath', () => {
  it('splits income so that the parts always add up to it', () => {
    expect(splitIncome(1000, 600, 100)).toEqual({ spent: 600, invested: 100, kept: 300, investedFromBefore: 0 });
    // More invested than was left: the rest came from money that was there.
    expect(splitIncome(1000, 600, 900)).toEqual({ spent: 600, invested: 400, kept: 0, investedFromBefore: 500 });
    // More spent than earned.
    expect(splitIncome(1000, 1500, 200)).toEqual({ spent: 1000, invested: 0, kept: 0, investedFromBefore: 200 });
    // Refunds larger than purchases.
    expect(splitIncome(1000, -50, 0)).toEqual({ spent: 0, invested: 0, kept: 1000, investedFromBefore: 0 });
  });

  it('asks only for statements that should be there', () => {
    const holes = [
      hole('gap', '2026-03-01', '2026-03-10'),
      hole('before_first', '2026-01-01', '2026-02-10'),
      hole('after_last', '2026-12-05', '2026-12-31'),
      hole('after_last', '2026-10-05', '2026-12-31'),
    ];
    expect(lateStatements(holes)).toEqual([holes[0], holes[3]]);
    expect(otherHoles(holes)).toEqual([holes[1], holes[2]]);
  });

  it('picks bar sizes that fit the range', () => {
    expect([7, 31, 90, 365].map(defaultTrendUnit)).toEqual(['day', 'day', 'week', 'month']);
    expect(trendUnits(5)).toEqual(['day']);
    expect(trendUnits(365)).toEqual(['week', 'month']);
    expect(trendUnits(731)).toEqual(['month']);
  });

  it('does not call a small share nothing', () => {
    expect(percent(1, 1000)).toBe('<1%');
    expect(percent(0, 1000)).toBe('0%');
    expect(percents([60.8, 6.5, 32.7])).toEqual(['61%', '6%', '33%']);
    expect(percents([999, 1])).toEqual(['100%', '<1%']);
  });

  it('draws both sides by month, and marks and leaves out months with a missing statement', () => {
    const daily = Array.from({ length: 61 }, (_, i) => ({ date: new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10), total: 10 }));
    const view = viewFromPeriod(
      makePeriod({
        period: { from: '2026-10-01', to: '2026-11-30', days: 61 },
        daily,
        previousDaily: null,
        moneyIn: [{ id: 'i', date: '2026-10-15', description: 'Example Payroll', amount: 3000, accountLabel: 'A', source: 'plaid' }],
      }),
    );
    const trend = buildTrend(view, 'month', new Set(), [hole('gap', '2026-11-05', '2026-11-08')], 'en-US');
    expect(trend.bars.map((b) => [b.key, b.value, b.compare, b.partial, b.whole])).toEqual([
      ['2026-10-01', 310, 3000, false, true],
      ['2026-11-01', 300, 0, true, false],
    ]);
    expect(trend.typical).toEqual({ spent: 310, income: 3000 });
    // By week income isn't drawn, and the first and last weeks aren't whole.
    const weeks = buildTrend(view, 'week', new Set(), [], 'en-US');
    expect(weeks.bars.every((b) => b.compare === null)).toBe(true);
    expect(weeks.bars.filter((b) => b.whole).length).toBeLessThan(weeks.bars.length);
    expect(weeks.typical?.spent).toBe(70);
  });

  it('counts every complete month although an account is no longer used, and calls nothing typical from a few', () => {
    const daily = Array.from({ length: 365 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), total: 10 }));
    const view = viewFromPeriod(makePeriod({ period: { from: '2026-01-01', to: '2026-12-31', days: 365 }, daily, previousDaily: null, moneyIn: [] }));
    const late = hole('after_last', '2026-03-10', '2026-12-31');
    const unused = buildTrend(view, 'month', new Set(), [{ ...late, dormant: true }], 'en-US');
    expect(unused.bars.filter((b) => b.whole)).toHaveLength(12);
    expect(unused.typical?.spent).toBeCloseTo(304.17, 1);
    expect(buildTrend(view, 'month', new Set(), [late], 'en-US').typical).toBeNull();
    expect(lateStatements([{ ...late, dormant: true }])).toEqual([]);
  });

  it.each([
    ['this range', { spend: 5, previousSpend: 0, moneyIn: 0, previousMoneyIn: 0 }],
    ['the range before', { spend: 0, previousSpend: 5, moneyIn: 0, previousMoneyIn: 0 }],
    ['income of the range before', { spend: 0, previousSpend: 0, moneyIn: 0, previousMoneyIn: 5 }],
  ])('compares nothing when an amount of %s has no exchange rate', (_, amounts) => {
    expect(noComparison(viewFromPeriod(makePeriod({ otherCurrencies: [] })), null)).toBeNull();
    expect(noComparison(viewFromPeriod(makePeriod({ otherCurrencies: [{ currency: 'INR', ...amounts }] })), null)).toBe('rates');
  });

  it('names a calendar year by its number', () => {
    expect(lastYearSelection('2027-01-02')).toEqual({ preset: 'custom', from: '2026-01-01', to: '2026-12-31' });
    expect(wholeYear({ from: '2026-01-01', to: '2026-12-31' })).toBe('2026');
    expect(wholeYear({ from: '2026-01-01', to: '2026-12-30' })).toBeNull();
  });
});
