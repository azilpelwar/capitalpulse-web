import { describe, expect, it } from 'vitest';
import { makePeriod } from '@/features/spending/periodTestFixtures';
import {
  bucketDaily,
  bucketPurchaseCounts,
  categoryDaily,
  daysBetween,
  defaultChartUnit,
  displayCategoryLabel,
  formatDayHeading,
  formatRange,
  monthSelection,
  selectedMonth,
  selectionTitle,
  shiftMonth,
  viewFromPeriod,
  viewFromSummary,
} from '@/features/spending/spendingView';
import { makeSummary } from '@/features/spending/testFixtures';

describe('viewFromPeriod', () => {
  it('carries the totals, the comparison and the money in', () => {
    const view = viewFromPeriod(makePeriod());
    expect(view.mode).toBe('period');
    expect(view.headlineLabel).toBe('Spent so far in December');
    expect(view.spend).toBe(162.19);
    expect(view.previousSpend).toBe(67.99);
    expect(view.compareLabel).toBe('November');
    expect(view.moneyIn?.total).toBe(3000);
    expect(view.transactionsPartial).toBe(false);
  });

  it('has no comparison when the history does not reach the previous period', () => {
    const view = viewFromPeriod(
      makePeriod({
        previous: { from: '2026-11-01', to: '2026-11-14', days: 14, coverage: 'none' },
        previousTotals: null,
        previousDaily: null,
      }),
    );
    expect(view.previousSpend).toBeNull();
    expect(view.previousDaily).toBeNull();
  });

  it('names custom ranges by their dates', () => {
    const view = viewFromPeriod(makePeriod({ preset: 'custom' }));
    expect(view.headlineLabel).toBe('Spent, Dec 1 – Dec 14, 2026');
    expect(view.compareLabel).toBe('Nov 1 – Nov 14');
  });
});

describe('months', () => {
  const today = '2026-12-14';

  it('asks for a month by its preset where there is one, and by its dates otherwise', () => {
    expect(monthSelection('2026-12', today)).toEqual({ preset: 'this_month' });
    expect(monthSelection('2026-11', today)).toEqual({ preset: 'last_month' });
    expect(monthSelection('2028-02', '2028-06-01')).toEqual({ preset: 'custom', from: '2028-02-01', to: '2028-02-29' });
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  });

  it('reads a selection back as a month, and names every range', () => {
    for (const month of ['2026-12', '2026-11', '2026-02']) expect(selectedMonth(monthSelection(month, today), today)).toBe(month);
    expect(selectedMonth({ preset: 'custom', from: '2026-02-01', to: '2026-02-27' }, today)).toBeNull();
    expect(selectionTitle({ preset: 'last_month' }, today)).toBe('November 2026');
    expect(selectionTitle({ preset: 'last_90_days' }, today)).toBe('Last 90 days');
    expect(selectionTitle({ preset: 'custom', from: '2026-02-03', to: '2026-02-05' }, today)).toBe('Feb 3 – Feb 5, 2026');
  });
});

describe('viewFromSummary', () => {
  it('draws the older summary: this month, no per-category comparison, latest purchases only', () => {
    const view = viewFromSummary(makeSummary());
    expect(view.mode).toBe('legacy');
    expect(view.headlineLabel).toBe('December 2026 so far');
    expect(view.spend).toBe(1234.56);
    expect(view.previousSpend).toBe(1000);
    expect(view.byCategory[0]).toEqual({ category: 'groceries', total: 500, count: 10, previousTotal: null });
    expect(view.transactions).toHaveLength(6);
    expect(view.transactions[0]?.merchantKey).toBe('EXAMPLE GROCER');
    expect(view.transactionsPartial).toBe(true);
    expect(view.otherCurrencies).toEqual([{ currency: 'USD', spend: 45 }]);
  });
});

describe('bucketDaily', () => {
  const daily = Array.from({ length: 16 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 10, 24 + i)).toISOString().slice(0, 10),
    total: i + 1,
  }));
  const previous = daily.map((d) => ({ date: d.date, total: 1 }));

  it('keeps days as they are, with the comparison by position', () => {
    const bars = bucketDaily(daily, previous, 'day');
    expect(bars).toHaveLength(16);
    expect(bars[0]).toMatchObject({ key: '2026-11-24', label: '24', value: 1, compare: 1 });
  });

  it('groups by week from the first day', () => {
    const bars = bucketDaily(daily, previous, 'week');
    expect(bars.map((b) => b.value)).toEqual([28, 77, 31]);
    expect(bars.map((b) => b.compare)).toEqual([7, 7, 2]);
    expect(bars[0]?.title).toBe('Nov 24 – Nov 30, 2026');
  });

  it('groups by calendar month', () => {
    const bars = bucketDaily(daily, null, 'month');
    expect(bars.map((b) => [b.label, b.value, b.compare])).toEqual([
      ['Nov', 28, null],
      ['Dec', 108, null],
    ]);
  });

  it('picks a sensible bar size for the range length', () => {
    expect(defaultChartUnit(21)).toBe('day');
    expect(defaultChartUnit(90)).toBe('week');
    expect(defaultChartUnit(355)).toBe('month');
  });
});

describe('helpers', () => {
  it('sums one category per day from the purchases', () => {
    const period = makePeriod();
    const days = categoryDaily(period.daily, period.transactions, 'groceries');
    expect(days.find((d) => d.date === '2026-12-05')?.total).toBe(60);
    expect(days.filter((d) => d.total !== 0)).toHaveLength(1);
  });

  it('labels built-in, custom and unknown categories', () => {
    expect(displayCategoryLabel('bills')).toBe('Bills & utilities');
    expect(displayCategoryLabel('c_pet_care', [{ key: 'c_pet_care', label: 'Pets' }])).toBe('Pets');
    // A key this build has never seen is shown in plain words, not as "Other".
    expect(displayCategoryLabel('c_car_parking')).toBe('Car parking');
    expect(displayCategoryLabel('childcare')).toBe('Childcare');
    expect(displayCategoryLabel(null)).toBe('Other');
  });

  it('formats ranges and day headings', () => {
    expect(formatRange('2026-12-01', '2026-12-21')).toBe('Dec 1 – Dec 21, 2026');
    expect(formatRange('2025-12-20', '2026-01-03')).toBe('Dec 20, 2025 – Jan 3, 2026');
    expect(formatDayHeading('2026-12-14', '2026-12-14')).toBe('Today');
    expect(formatDayHeading('2026-12-13', '2026-12-14')).toBe('Yesterday');
    expect(formatDayHeading('2026-12-11', '2026-12-14')).toBe('Fri, Dec 11');
    expect(daysBetween('2026-12-01', '2026-12-21')).toBe(21);
    expect(daysBetween('2026-12-21', '2026-12-01')).toBe(0);
  });
});

describe('bucketPurchaseCounts', () => {
  const period = makePeriod();

  it('counts the rows of the purchase list per day', () => {
    const counts = bucketPurchaseCounts(period.daily, period.transactions, 'day');
    expect(counts).toHaveLength(14);
    expect(counts[4]).toBe(2);
    expect(counts[9]).toBe(2);
    expect(counts[11]).toBe(1);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(period.totals.count);
  });

  it('lines up with the bars of every unit and can count one category', () => {
    for (const unit of ['day', 'week', 'month'] as const) {
      expect(bucketPurchaseCounts(period.daily, period.transactions, unit)).toHaveLength(
        bucketDaily(period.daily, null, unit).length,
      );
    }
    expect(bucketPurchaseCounts(period.daily, period.transactions, 'week')).toEqual([2, 3]);
    expect(bucketPurchaseCounts(period.daily, period.transactions, 'week', 'dining')).toEqual([0, 2]);
  });

  it('follows calendar months across a year end', () => {
    const daily = ['2026-12-30', '2026-12-31', '2027-01-01'].map((date) => ({ date, total: 1 }));
    const tx = (date: string) => ({ ...period.transactions[0]!, date, amount: 5 });
    expect(bucketPurchaseCounts(daily, [tx('2026-12-31'), tx('2027-01-01'), tx('2027-01-01')], 'month')).toEqual([1, 2]);
  });
});
