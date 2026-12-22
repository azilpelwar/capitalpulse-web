import { describe, expect, it } from 'vitest';
import {
  chartSummary,
  formatChartDelta,
  formatChartValue,
  groupPieSlices,
  pickInitialCurrency,
  toBenchmarkPoints,
  toLinePoints,
  comparisonNote,
  isAmountBarKind,
  isMonthSeries,
  monthLabels,
} from '@/features/chat/charts/chartFormat';
import type { ChartPayload } from '@/features/chat/contract';
import {
  allocationPieUngrouped,
  emptySeriesChart,
  holdingsBarChart,
  netWorthChart,
  netWorthVsBenchmarkChart,
  netWorthVsBenchmarkNoBChart,
  netWorthVsBenchmarkPartialBChart,
  spendingByCategoryChart,
  spendingTrendChart,
} from '@/features/chat/mocks/fixtures';

describe('formatChartValue', () => {
  it('formats USD, CAD as C$, and INR with en-IN grouping', () => {
    expect(formatChartValue(118500, { currency: 'USD' })).toBe('$118,500.00');
    expect(formatChartValue(162345, { currency: 'CAD' })).toMatch(/^C\$/);
    expect(formatChartValue(9835500, { currency: 'INR' })).toBe('₹98,35,500.00');
  });

  it('formats large INR with Indian grouping (page 5)', () => {
    expect(formatChartValue(98355000, { currency: 'INR' })).toBe(
      '₹9,83,55,000.00',
    );
  });

  it('formats percent and fx_rate (4 decimals, no symbol)', () => {
    expect(
      formatChartValue(12.345, { currency: 'USD', valueFormat: 'percent' }),
    ).toBe('12.35%');
    expect(
      formatChartValue(83.12345, { currency: 'USD', kind: 'fx_rate' }),
    ).toBe('83.1235');
  });

  it('never formats non-finite values as NaN strings', () => {
    expect(formatChartValue(Number.NaN, { currency: 'USD' })).toBe('');
    expect(formatChartValue(Number.POSITIVE_INFINITY, { currency: 'INR' })).toBe(
      '',
    );
  });

  it('formats fx_rate by kind even when valueFormat is currency', () => {
    expect(
      formatChartValue(83.1, {
        currency: 'INR',
        kind: 'fx_rate',
        valueFormat: 'currency',
      }),
    ).toBe('83.1000');
  });

  it('omits As of from the summary when asOf is blank', () => {
    const summary = chartSummary({ ...netWorthChart, asOf: '' }, 'USD');
    expect(summary).not.toMatch(/As of/i);
    expect(summary).not.toMatch(/As of\s*\./i);
  });

  it('includes BASE/QUOTE from params.symbol in the fx_rate summary', () => {
    const summary = chartSummary(
      {
        chartId: 'fx',
        kind: 'fx_rate',
        type: 'line',
        title: 'USD/INR',
        range: '1M',
        rangeOptions: ['1W', '1M', '3M', '6M', '1Y'],
        params: { symbol: 'USD/INR' },
        defaultCurrency: 'INR',
        series: {
          INR: [
            { x: '2026-09-01', y: 83.0 },
            { x: '2026-10-01', y: 83.5 },
          ],
        },
        valueFormat: 'currency',
        asOf: '2026-10-01',
        footnotes: [],
      },
      'INR',
    );
    expect(summary).toContain('USD/INR');
    expect(summary).toContain('83.0000');
    expect(summary).toContain('83.5000');
  });

  it('uses full Indian digit grouping for INR display values (D6 tooltips/summary)', () => {
    expect(formatChartValue(1234567.89, { currency: 'INR' })).toBe(
      '₹12,34,567.89',
    );
    expect(
      chartSummary(
        {
          ...netWorthChart,
          series: {
            INR: [
              { x: '2026-07-01', y: 1234567.89 },
              { x: '2026-10-01', y: 2345678.9 },
            ],
          },
        },
        'INR',
      ),
    ).toContain('₹12,34,567.89');
  });

  it('falls unknown valueFormat back to currency', () => {
    expect(
      formatChartValue(10, {
        currency: 'USD',
        valueFormat: 'weird' as 'currency',
      }),
    ).toBe('$10.00');
  });

  it('shows unknown currency keys by their key', () => {
    expect(formatChartValue(12.5, { currency: 'JPY' })).toBe('12.50 JPY');
  });
});

describe('formatChartDelta', () => {
  it('returns +/− signs and direction', () => {
    const up = formatChartDelta(100, 110, { currency: 'USD' });
    expect(up.sign).toBe('+');
    expect(up.direction).toBe('up');
    expect(up.abs).toBe('$10.00');
    expect(up.pct).toBe('10.00%');

    const down = formatChartDelta(100, 90, { currency: 'CAD' });
    expect(down.sign).toBe('−');
    expect(down.direction).toBe('down');
    expect(down.abs).toMatch(/^C\$/);
    expect(down.showPercentOfStart).toBe(true);
  });

  it('hides a zero percent-of-start and a percent-series parenthetical', () => {
    const percent = formatChartDelta(0, 7.4, {
      currency: 'USD',
      valueFormat: 'percent',
    });
    expect(percent.abs).toBe('7.40%');
    expect(percent.showPercentOfStart).toBe(false);
    expect(percent.direction).toBe('up');

    const tiny = formatChartDelta(100, 100.001, { currency: 'USD' });
    expect(tiny.abs).toBe('$0.00');
    expect(tiny.direction).toBe('flat');
  });
});

describe('pickInitialCurrency', () => {
  it('prefers displayCurrency when present in series', () => {
    expect(pickInitialCurrency(netWorthChart, 'INR')).toBe('INR');
  });

  it('falls back to defaultCurrency then CAD then first key', () => {
    const onlyCad: ChartPayload = {
      ...netWorthChart,
      defaultCurrency: 'CAD',
      series: { CAD: netWorthChart.series.CAD! },
    };
    expect(pickInitialCurrency(onlyCad, 'USD')).toBe('CAD');

    const onlyJpy: ChartPayload = {
      ...netWorthChart,
      defaultCurrency: 'USD',
      series: { JPY: [{ x: '2026-10-01', y: 1 }] },
    };
    expect(pickInitialCurrency(onlyJpy, 'USD')).toBe('JPY');
  });
});

describe('toLinePoints', () => {
  it('drops invalid dates and non-finite y, keeps last duplicate, sorts', () => {
    expect(
      toLinePoints([
        { x: '2026-10-03', y: 3 },
        { x: 'not-a-date', y: 9 },
        { x: '2026-10-01', y: 1 },
        { x: '2026-10-01', y: 11 },
        { x: '2026-10-02', y: Number.NaN },
        { x: '2026-10-02', y: 2 },
      ]),
    ).toEqual([
      { time: '2026-10-01', value: 11 },
      { time: '2026-10-02', value: 2 },
      { time: '2026-10-03', value: 3 },
    ]);
  });
});

describe('toBenchmarkPoints', () => {
  it('includes only finite b points (with / without / partial)', () => {
    expect(toBenchmarkPoints(netWorthVsBenchmarkChart.series.USD)).toEqual([
      { time: '2026-07-01', value: 0 },
      { time: '2026-08-01', value: 1.8 },
      { time: '2026-09-01', value: 3.2 },
      { time: '2026-10-01', value: 4.9 },
    ]);
    expect(toBenchmarkPoints(netWorthVsBenchmarkNoBChart.series.USD)).toEqual(
      [],
    );
    expect(
      toBenchmarkPoints(netWorthVsBenchmarkPartialBChart.series.USD),
    ).toEqual([
      { time: '2026-07-01', value: 0 },
      { time: '2026-09-01', value: 3.2 },
    ]);
  });
});

describe('groupPieSlices', () => {
  it('leaves 8 slices untouched', () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({
      x: `S${i}`,
      y: 10 - i,
    }));
    expect(groupPieSlices(eight)).toHaveLength(8);
  });

  it('groups 11 into top 7 + Other with correct sum', () => {
    const grouped = groupPieSlices(allocationPieUngrouped.series.USD);
    expect(grouped).toHaveLength(8);
    expect(grouped[7]?.name).toBe('Other');
    // H+I+J+K = 40+30+20+10 = 100
    expect(grouped[7]?.value).toBe(100);
    expect(grouped[0]?.name).toBe('A');
  });
});

describe('chartSummary', () => {
  it('summarizes line, pie, bar and empty', () => {
    const line = chartSummary(netWorthChart, 'USD');
    expect(line).toContain('Net worth (mock)');
    expect(line).toContain('3M');
    expect(line).toContain('As of 2026-10-01');

    const pie = chartSummary(
      {
        ...allocationPieUngrouped,
        series: {
          USD: [
            { x: 'Tech', y: 75 },
            { x: 'Other', y: 25 },
          ],
        },
      },
      'USD',
    );
    expect(pie).toContain('Tech 75%');
    expect(pie).toContain('As of');

    const bar = chartSummary(holdingsBarChart, 'USD');
    expect(bar).toContain('ACME');
    expect(bar).toContain('As of');

    const empty = chartSummary(emptySeriesChart, 'CAD');
    expect(empty).toContain('no data');
    expect(empty).toContain('No history available');
  });

  it('treats missing footnotes as empty', () => {
    const chart = {
      ...emptySeriesChart,
      footnotes: undefined as unknown as string[],
      series: {},
    };
    expect(chartSummary(chart, 'CAD')).toContain('no data');
  });
});

describe('spending chart helpers', () => {
  it('recognises a month timeline and names its months', () => {
    expect(isMonthSeries(spendingTrendChart.series.CAD)).toBe(true);
    expect(isMonthSeries(spendingByCategoryChart.series.CAD)).toBe(false);
    expect(isMonthSeries([])).toBe(false);
    expect(isMonthSeries([{ x: '2026-13', y: 1 }])).toBe(false);
    expect(monthLabels('2026-12')).toEqual({ short: 'Dec', long: 'December 2026' });
    expect(monthLabels('soon')).toEqual({ short: 'soon', long: 'soon' });
  });

  it('treats every spending kind, present or future, as amount bars', () => {
    expect(isAmountBarKind('holdings_bar')).toBe(true);
    expect(isAmountBarKind('spending_by_category')).toBe(true);
    expect(isAmountBarKind('spending_by_card')).toBe(true);
    expect(isAmountBarKind('gain_ranking')).toBe(false);
  });

  it('describes the earlier period only when the chart carries it', () => {
    const opts = { currency: 'CAD', valueFormat: 'currency' };
    expect(comparisonNote({ x: 'Dining', y: 150, b: 50 }, opts)).toBe('C$50.00 before');
    expect(comparisonNote({ x: 'Pets', y: 30, b: 0 }, opts)).toBe('Nothing before');
    expect(comparisonNote({ x: 'Travel', y: 0, b: 0 }, opts)).toBeNull();
    expect(comparisonNote({ x: 'Dining', y: 150 }, opts)).toBeNull();
  });

  it('reads a spending chart out with the earlier amounts', () => {
    expect(chartSummary(spendingByCategoryChart, 'CAD')).toContain('Dining C$418.75 (c$262.30 before)');
    expect(chartSummary(spendingByCategoryChart, 'CAD')).toContain('Pets C$96.20 (nothing before)');
  });
});
