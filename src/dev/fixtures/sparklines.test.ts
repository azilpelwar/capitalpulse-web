import { describe, expect, it } from 'vitest';
import { MANY_HOLDINGS } from '@/dev/fixtures/manyHoldings';
import { buildSparklines } from '@/dev/fixtures/sparklines';
import { buildRows } from '@/features/portfolio/holdingsModel';
import { planTable } from '@/features/portfolio/holdingsColumns';
import { rowTexts } from '@/features/portfolio/holdingsRowText';
import { sparklineOf } from '@/hooks/usePortfolioSparklines';
import type { Holding } from '@/types/portfolio';

const same = (amount: number) => amount;
const holdings = MANY_HOLDINGS as unknown as Holding[];

/** The preview data must keep reproducing what the Holdings review found. */
describe('many-holdings preview data for the Holdings review', () => {
  const rows = buildRows(holdings, 'CAD', same);

  it('has internal-code symbols with a headline, and one with no name at all', () => {
    const synthetic = MANY_HOLDINGS.filter((h) => h.symbolIsSynthetic);
    expect(synthetic.length).toBeGreaterThan(20);
    expect(new Set(synthetic.map((h) => h.symbol.split(':')[0])).size).toBeGreaterThan(3);
    expect(synthetic.some((h) => !h.symbol.includes(':'))).toBe(true); // a bare ISIN
    expect(synthetic.some((h) => h.name == null)).toBe(true);
    for (const row of rows.filter((r) => r.holding.symbolIsSynthetic && r.holding.name)) {
      expect(row.title).not.toMatch(/^[A-Z]+:/);
      expect(row.title.length).toBeLessThanOrEqual(29);
    }
  });

  it('has numbers that are wide on screen', () => {
    const texts = rows.map((row) => rowTexts(row, 'CAD'));
    expect(texts.some((t) => /^\d{1,3},\d{3}\.\d{3}$/.test(t.qty))).toBe(true); // fund units
    expect(texts.some((t) => /^\d,\d{3},\d{3}$/.test(t.qty))).toBe(true); // millions
    expect(texts.some((t) => /^₹\d{3},\d{3}\.\d{2}$/.test(t.price[0]))).toBe(true); // six-digit price
    // Wide numbers make a wider table than the old fixed 60px quantity column could hold.
    expect(planTable(texts, 0, { showToday: true, showLine: true })!.widths.qty!.ch).toBeGreaterThan(9);
  });

  it('has unknown cost in every kind of account, and more than enough holdings for several pages', () => {
    expect(rows.length).toBeGreaterThan(150);
    expect(rows.filter((row) => !row.costKnown).length).toBeGreaterThan(8);
    expect(new Set(rows.map((row) => row.accountType?.key)).size).toBeGreaterThan(4);
  });

  it('has a price line for most securities, none for funds, and both kinds of "no line"', () => {
    const response = buildSparklines(MANY_HOLDINGS);
    const states = rows.map((row) => sparklineOf(response, row.priceKey));
    const count = (test: (state: (typeof states)[number]) => boolean) => states.filter(test).length;
    expect(count((s) => s.status === 'ready')).toBeGreaterThan(rows.length / 2);
    expect(count((s) => s.status === 'none' && s.reason === 'no_history')).toBeGreaterThan(20);
    expect(count((s) => s.status === 'none' && s.reason === 'no_prices')).toBeGreaterThan(5);
    expect(Object.values(response.unavailable).every((reason) => reason === 'no_prices')).toBe(true);
    // Lines that went up and lines that went down.
    const ready = states.filter((s) => s.status === 'ready');
    expect(ready.some((s) => s.closes[s.closes.length - 1]! > s.closes[0]!)).toBe(true);
    expect(ready.some((s) => s.closes[s.closes.length - 1]! < s.closes[0]!)).toBe(true);
  });

  it('gives one series to a security held in several accounts', () => {
    const response = buildSparklines(MANY_HOLDINGS);
    const accountsByKey = new Map<string, number>();
    for (const h of MANY_HOLDINGS) if (h.priceKey) accountsByKey.set(h.priceKey, (accountsByKey.get(h.priceKey) ?? 0) + 1);
    expect([...accountsByKey.values()].some((n) => n >= 3)).toBe(true);
    const keys = new Set(MANY_HOLDINGS.map((h) => h.priceKey).filter(Boolean));
    expect(Object.keys(response.series).length + Object.keys(response.unavailable).length).toBe(keys.size);
    expect(keys.size).toBeLessThan(MANY_HOLDINGS.filter((h) => h.priceKey).length);
    // Funds, bonds and cash are not linked to a price series.
    expect(MANY_HOLDINGS.filter((h) => h.symbol.includes(':')).every((h) => h.priceKey === null)).toBe(true);
  });
});
