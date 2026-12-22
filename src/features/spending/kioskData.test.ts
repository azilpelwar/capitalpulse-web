import { describe, expect, it } from 'vitest';
import { averageDay, categoryRows, previousWeekTotal, REST_KEY } from '@/features/spending/kioskData';
import { makeSummary } from '@/features/spending/testFixtures';

const sum = (rows: { total: number }[]) => rows.reduce((s, r) => s + r.total, 0);

describe('categoryRows', () => {
  it('lists every category when they fit', () => {
    const rows = categoryRows(makeSummary(), 6);
    expect(rows.map((r) => r.key)).toEqual(['groceries', 'dining', 'transport', 'subscriptions', 'shopping', 'other']);
    expect(sum(rows)).toBeCloseTo(1234.56);
  });

  it('folds the tail into one row, so the rows still add up to the month', () => {
    const rows = categoryRows(makeSummary(), 4);
    expect(rows).toHaveLength(4);
    expect(rows[3]).toMatchObject({ key: REST_KEY, label: '3 more categories', slot: 'other' });
    expect(sum(rows)).toBeCloseTo(1234.56);
  });

  it('gives a net refund no share', () => {
    const byCategory = [
      { category: 'dining', total: 100, count: 2 },
      { category: 'shopping', total: -20, count: 1 },
    ];
    expect(categoryRows(makeSummary({ byCategory }), 6).map((r) => r.share)).toEqual([100, 0]);
  });
});

describe('daily figures', () => {
  const daily = Array.from({ length: 14 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, total: i < 7 ? 10 : 20 }));

  it('leaves today out of the average', () => {
    expect(averageDay([{ date: '2026-12-01', total: 10 }, { date: '2026-12-02', total: 30 }, { date: '2026-12-03', total: 999 }])).toBe(20);
    expect(averageDay([])).toBeNull();
  });

  it('sums the 7 days before the last 7, and says so when it cannot', () => {
    expect(previousWeekTotal(daily)).toBe(70);
    expect(previousWeekTotal(daily.slice(1))).toBeNull();
  });
});
