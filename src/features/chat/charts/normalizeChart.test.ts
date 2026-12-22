import { describe, expect, it } from 'vitest';
import { normalizeChart } from '@/features/chat/charts/normalizeChart';
import { netWorthChart } from '@/features/chat/mocks/fixtures';

describe('normalizeChart', () => {
  it('returns empty series and rangeOptions when missing', () => {
    const chart = normalizeChart({
      chartId: 'x',
      kind: 'net_worth',
      type: 'line',
      title: 'T',
      range: '3M',
      defaultCurrency: 'USD',
      valueFormat: 'currency',
      asOf: '2026-10-01',
    });
    expect(chart.series).toEqual({});
    expect(chart.rangeOptions).toEqual([]);
    expect(chart.params).toEqual({});
    expect(chart.footnotes).toEqual([]);
  });

  it('coerces non-array series values to []', () => {
    const chart = normalizeChart({
      ...netWorthChart,
      series: { USD: 'nope', CAD: null },
    });
    expect(chart.series.USD).toEqual([]);
    expect(chart.series.CAD).toEqual([]);
  });

  it('drops non-finite and null y values', () => {
    const chart = normalizeChart({
      ...netWorthChart,
      series: {
        USD: [
          { x: '2026-09-01', y: 100 },
          { x: '2026-09-02', y: Number.NaN },
          { x: '2026-09-03', y: null },
          { x: '2026-09-04', y: 'abc' },
          { x: '2026-09-05', y: 200 },
          { x: 12, y: 300 },
        ],
      },
    });
    expect(chart.series.USD).toEqual([
      { x: '2026-09-01', y: 100 },
      { x: '2026-09-05', y: 200 },
    ]);
  });

  it('keeps finite b and drops non-finite b', () => {
    const chart = normalizeChart({
      ...netWorthChart,
      series: {
        USD: [
          { x: '2026-09-01', y: 1, b: 2 },
          { x: '2026-09-02', y: 3, b: Number.NaN },
          { x: '2026-09-03', y: 4, b: 'x' },
        ],
      },
    });
    expect(chart.series.USD).toEqual([
      { x: '2026-09-01', y: 1, b: 2 },
      { x: '2026-09-02', y: 3 },
      { x: '2026-09-03', y: 4 },
    ]);
  });

  it('normalises a non-object input to a safe empty chart', () => {
    const chart = normalizeChart(null);
    expect(chart.series).toEqual({});
    expect(chart.rangeOptions).toEqual([]);
    expect(chart.type).toBe('unknown');
  });

  it('rejects a plain object missing chartId or type', () => {
    expect(() => normalizeChart({})).toThrow(/missing chartId or type/i);
    expect(() =>
      normalizeChart({ chartId: 'x', title: 'T' }),
    ).toThrow(/missing chartId or type/i);
    expect(() =>
      normalizeChart({ type: 'line', title: 'T' }),
    ).toThrow(/missing chartId or type/i);
    expect(() =>
      normalizeChart({ chartId: '  ', type: 'line' }),
    ).toThrow(/missing chartId or type/i);
  });
});

describe('normalizeChart spending params', () => {
  it('keeps the period, months, category and merchant of a spending chart', () => {
    const chart = normalizeChart({
      chartId: 'c1',
      type: 'bar',
      kind: 'spending_by_merchant',
      params: { period: 'custom', from: '2026-11-01', to: '2026-11-30', category: 'c_pets', merchant: 'vet', months: 6, extra: 1 },
      series: { CAD: [{ x: 'Example Vet', y: 80, b: 20 }] },
    });
    expect(chart.params).toEqual({
      period: 'custom',
      from: '2026-11-01',
      to: '2026-11-30',
      category: 'c_pets',
      merchant: 'vet',
      months: 6,
    });
    expect(chart.series.CAD).toEqual([{ x: 'Example Vet', y: 80, b: 20 }]);
  });

  it('drops params of the wrong type', () => {
    const chart = normalizeChart({ chartId: 'c1', type: 'bar', params: { months: '6', category: 7, period: '' } });
    expect(chart.params).toEqual({});
  });
});
