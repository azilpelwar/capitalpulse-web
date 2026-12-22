import { describe, expect, it } from 'vitest';
import { CH_PX, columnCss, planTable, textUnits, type RowTexts } from '@/features/portfolio/holdingsColumns';

const row = (partial: Partial<RowTexts> = {}): RowTexts => ({
  qty: '10',
  price: ['$10.00', 'avg $9.00'],
  value: ['C$100', ''],
  gain: ['+C$10', '+11.1%'],
  ...partial,
});
const ALL = { showToday: true, showLine: true };

describe('holdings table columns', () => {
  it('measures a digit as one ch and never a string as narrower than its digits', () => {
    expect(textUnits('1234567890')).toBe(10);
    expect(textUnits('13,780.723')).toBeGreaterThan(8);
    expect(textUnits('13,780.723')).toBeLessThanOrEqual(10);
    expect(textUnits('₹128,450.55')).toBeGreaterThan(textUnits('128,450.55'));
    // The small second line is narrower than the same text on the first line.
    expect(textUnits('avg ₹48.61', 12)).toBeLessThan(textUnits('avg ₹48.61'));
  });

  it('makes every number column at least as wide as its longest value', () => {
    const rows = [
      row(),
      row({ qty: '13,780.723', price: ['₹128,450.55', 'avg ₹112,300.10'], value: ['C$1,234,567', '₹75,000,000'], gain: ['+C$234,567', '+166.5%'] }),
    ];
    const plan = planTable(rows, 0, ALL)!;
    expect(plan.widths.qty!.ch).toBeGreaterThanOrEqual(textUnits('13,780.723'));
    expect(plan.widths.price!.ch).toBeGreaterThanOrEqual(textUnits('₹128,450.55'));
    expect(plan.widths.price!.ch).toBeGreaterThanOrEqual(textUnits('avg ₹112,300.10', 12));
    expect(plan.widths.value!.ch).toBeGreaterThanOrEqual(textUnits('C$1,234,567'));
    expect(plan.widths.gain!.ch).toBeGreaterThanOrEqual(textUnits('+C$234,567'));
    // Wider values, wider table: the widths follow the data.
    expect(plan.minWidth).toBeGreaterThan(planTable([row()], 0, ALL)!.minWidth);
  });

  it('is wide enough for "Cost unknown" and for masked amounts', () => {
    const unknown = planTable([row({ gain: ['Cost unknown', ''] })], 0, ALL)!;
    expect(unknown.widths.gain!.ch).toBeGreaterThanOrEqual(textUnits('Cost unknown'));
    expect(planTable([row({ qty: '••••', value: ['C$••••', '₹••••'] })], 0, ALL)).not.toBeNull();
  });

  it('never makes a column narrower than its header', () => {
    const plan = planTable([row({ qty: '1' })], 0, ALL)!;
    const px = plan.widths.qty!.ch * CH_PX + plan.widths.qty!.px;
    expect(px).toBeGreaterThanOrEqual(textUnits('Qty', 12) * CH_PX + 16 + 16);
  });

  it('drops to fewer columns, then to no table, as the space shrinks', () => {
    const rows = [row({ qty: '13,780.723' })];
    const wide = planTable(rows, 2000, ALL)!;
    expect(wide.density).toBe('wide');
    expect(wide.columns).toEqual(['holding', 'qty', 'price', 'today', 'value', 'share', 'gain', 'line', 'actions']);

    const narrow = planTable(rows, wide.minWidth - 1, ALL)!;
    expect(narrow.density).toBe('narrow');
    expect(narrow.columns).not.toContain('share');
    expect(narrow.minWidth).toBeLessThan(wide.minWidth);

    // With a panel beside the list: the price line stays while it fits, with less room for the name and smaller buttons.
    const snug = planTable(rows, narrow.minWidth - 1, ALL)!;
    expect(snug.density).toBe('snug');
    expect(snug.columns).toEqual(['holding', 'qty', 'price', 'today', 'value', 'gain', 'line', 'actions']);
    expect(snug.minWidth).toBeLessThan(narrow.minWidth);
    // Without price lines there is no snug step.
    expect(planTable(rows, narrow.minWidth - 1, { ...ALL, showLine: false })!.density).not.toBe('snug');

    // Narrower still: no price line either.
    const compact = planTable(rows, snug.minWidth - 1, ALL)!;
    expect(compact.density).toBe('compact');
    expect(compact.columns).toEqual(['holding', 'qty', 'price', 'today', 'value', 'gain', 'actions']);
    expect(compact.minWidth).toBeLessThan(snug.minWidth);

    expect(planTable(rows, compact.minWidth - 1, ALL)).toBeNull();
    // Not measured yet: assume there is room.
    expect(planTable(rows, 0, ALL)!.density).toBe('wide');
  });

  it('leaves out the columns the data cannot fill', () => {
    const plan = planTable([row()], 0, { showToday: false, showLine: false })!;
    expect(plan.columns).toEqual(['holding', 'qty', 'price', 'value', 'share', 'gain', 'actions']);
    expect(plan.minWidth).toBeLessThan(planTable([row()], 0, ALL)!.minWidth);
  });

  it('writes widths as CSS lengths', () => {
    expect(columnCss({ ch: 10.5, px: 16 })).toBe('calc(10.5ch + 16px)');
    expect(columnCss({ ch: 0, px: 76 })).toBe('76px');
    expect(columnCss(undefined)).toBeUndefined();
    expect(planTable([row()], 0, ALL)!.minWidthCss).toMatch(/^calc\([\d.]+ch \+ \d+px\)$/);
  });
});
