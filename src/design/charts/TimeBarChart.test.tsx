import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAmountsHidden, maskAmount } from '@/design/amountVisibility';
import { chartMock } from '@/test/lightweightChartsMock';

vi.mock('lightweight-charts', async () => (await import('@/test/lightweightChartsMock')).lightweightChartsModule());

import { TimeBarChart, type TimeBarDatum } from '@/design/charts/TimeBarChart';

const money = (value: number) => maskAmount(`$${value.toFixed(2)}`);

const DATA: TimeBarDatum[] = [
  { time: '2026-12-01', title: 'Dec 1, 2026', value: 10, compare: 4, note: '1 purchase' },
  { time: '2026-12-02', title: 'Dec 2, 2026', value: 0, compare: 6, note: '0 purchases' },
  { time: '2026-12-03', title: 'Dec 3, 2026', value: 25.5, compare: 25.5, note: '3 purchases' },
  { time: '2026-12-04', title: 'Dec 4, 2026', value: -5, compare: null, note: null },
];

function renderChart(props: Partial<Parameters<typeof TimeBarChart>[0]> = {}) {
  return render(
    <TimeBarChart
      ariaLabel="Spending by day"
      data={DATA}
      formatValue={money}
      seriesLabel="December"
      compareLabel="November"
      summary={{ title: 'Dec 1 – Dec 4, 2026', value: 35.5, compare: 35.5, note: '4 purchases' }}
      {...props}
    />,
  );
}

const readout = () => screen.getByTestId('chart-readout');

describe('TimeBarChart', () => {
  beforeEach(() => chartMock.reset());
  afterEach(() => act(() => setAmountsHidden(false)));

  it('draws histogram bars with the comparison as a second, line series', () => {
    renderChart();
    expect(chartMock.series.map((s) => s.type)).toEqual(['HistogramSeries', 'LineSeries']);
    const [bars, line] = chartMock.series;
    // Values below zero draw as zero; a missing comparison is left out of the line.
    expect(bars?.setData).toHaveBeenCalledWith([
      { time: '2026-12-01', value: 10 },
      { time: '2026-12-02', value: 0 },
      { time: '2026-12-03', value: 25.5 },
      { time: '2026-12-04', value: 0 },
    ]);
    expect(line?.setData.mock.calls[0]?.[0]).toHaveLength(3);
    // Whole bars at both ends.
    expect(chartMock.setVisibleLogicalRange).toHaveBeenCalledWith({ from: -0.5, to: 3.5 });
    // No scrolling or zooming: the page keeps the wheel and the vertical swipe.
    expect(chartMock.charts[0]).toMatchObject({ handleScroll: false, handleScale: false });
  });

  it('draws a filled line in the area variant', () => {
    renderChart({ variant: 'area' });
    expect(chartMock.series.map((s) => s.type)).toEqual(['AreaSeries', 'LineSeries']);
    expect(chartMock.fitContent).toHaveBeenCalled();
  });

  it('shows the summary until the pointer is over a mark, then that mark, then the summary again', () => {
    renderChart();
    expect(readout()).toHaveTextContent('Dec 1 – Dec 4, 2026');
    expect(readout()).toHaveTextContent('December$35.50');
    expect(readout()).toHaveTextContent('4 purchases');

    act(() => chartMock.moveCrosshair('2026-12-01'));
    expect(readout()).toHaveTextContent('Dec 1, 2026');
    expect(readout()).toHaveTextContent('December$10.00');
    expect(readout()).toHaveTextContent('November$4.00');
    expect(readout()).toHaveTextContent('+$6.00');
    expect(readout()).toHaveTextContent('1 purchase');
    expect(readout()).toHaveAttribute('data-active', '2026-12-01');

    act(() => chartMock.moveCrosshair('2026-12-03'));
    expect(readout()).toHaveTextContent('Dec 3, 2026');
    expect(readout()).toHaveTextContent('no change');

    act(() => chartMock.moveCrosshair(undefined));
    expect(readout()).toHaveTextContent('Dec 1 – Dec 4, 2026');
    expect(readout()).toHaveAttribute('data-active', '');
  });

  it('emphasises the bar under the crosshair', () => {
    renderChart();
    const bars = chartMock.series[0];
    act(() => chartMock.moveCrosshair('2026-12-03'));
    const painted = bars?.setData.mock.calls.at(-1)?.[0] as { time: string; color?: string }[];
    expect(painted.find((d) => d.time === '2026-12-03')?.color).toBeUndefined();
    expect(painted.filter((d) => d.color !== undefined)).toHaveLength(3);
  });

  it('uses the caller\'s words for the difference', () => {
    renderChart({
      describeDifference: (value, compare) => ({ text: value > compare ? 'more' : 'not more', tone: 'loss' }),
    });
    act(() => chartMock.moveCrosshair('2026-12-01'));
    expect(within(readout()).getByText('more')).toHaveClass('text-cp-loss');
  });

  it('follows a touch: tap or drag selects the mark under the finger and keeps it', () => {
    renderChart();
    const canvas = document.querySelector('[data-chart-canvas]') as HTMLElement;
    fireEvent.touchStart(canvas, { touches: [{ clientX: 11, clientY: 5 }] });
    expect(readout()).toHaveTextContent('Dec 2, 2026');
    expect(chartMock.setCrosshairPosition).toHaveBeenLastCalledWith(0, '2026-12-02', chartMock.series[0]);
    fireEvent.touchMove(canvas, { touches: [{ clientX: 400, clientY: 5 }] });
    expect(readout()).toHaveTextContent('Dec 4, 2026');
    // The library reports "no point" when the finger lifts: the read-out stays.
    act(() => chartMock.moveCrosshair(undefined));
    expect(readout()).toHaveTextContent('Dec 4, 2026');
  });

  it('is operable from the keyboard and announces each value', () => {
    renderChart();
    const chart = screen.getByRole('group', { name: 'Spending by day' });
    expect(chart).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(chart, { key: 'ArrowRight' });
    expect(readout()).toHaveTextContent('Dec 1, 2026');
    expect(screen.getByTestId('chart-announcement')).toHaveTextContent(
      'Dec 1, 2026: December $10.00, November $4.00, +$6.00, 1 purchase',
    );
    fireEvent.keyDown(chart, { key: 'End' });
    expect(readout()).toHaveTextContent('Dec 4, 2026');
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(readout()).toHaveTextContent('Dec 3, 2026');
    fireEvent.keyDown(chart, { key: 'Home' });
    expect(readout()).toHaveTextContent('Dec 1, 2026');
    fireEvent.keyDown(chart, { key: 'Escape' });
    expect(readout()).toHaveTextContent('Dec 1 – Dec 4, 2026');
    expect(chartMock.clearCrosshairPosition).toHaveBeenCalled();
  });

  it('gives screen readers the same numbers as a table', () => {
    renderChart();
    const table = screen.getByRole('table', { name: 'Spending by day' });
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveTextContent('PeriodDecemberNovemberNote');
    expect(rows[1]).toHaveTextContent('Dec 1, 2026$10.00$4.001 purchase');
  });

  it('masks the read-out, the table and the axis when amounts are hidden', () => {
    renderChart({ formatAxisValue: (value) => maskAmount(`$${Math.round(value)}`) });
    act(() => chartMock.moveCrosshair('2026-12-01'));
    act(() => setAmountsHidden(true));
    expect(readout()).toHaveTextContent('••••');
    expect(readout().textContent).not.toMatch(/\$\d/);
    expect(screen.getByRole('table').textContent).not.toMatch(/\$\d/);

    const localization = chartMock.charts[0]?.localization as { tickmarksPriceFormatter: (v: number[]) => string[] };
    expect(localization.tickmarksPriceFormatter([0, 100])).toEqual([money(0), money(100)]);
    const priceFormat = chartMock.series[0]?.options.priceFormat as { formatter: (v: number) => string };
    expect(priceFormat.formatter(12)).toBe(money(12));
    expect(money(12)).not.toMatch(/\d/);
    // The chart is told to draw its labels again.
    expect(chartMock.applyOptions).toHaveBeenCalled();
  });

  it('falls back to exact axis labels when the short ones would repeat', () => {
    renderChart({ formatAxisValue: (value) => `$${Math.round(value)}` });
    const localization = chartMock.charts[0]?.localization as { tickmarksPriceFormatter: (v: number[]) => string[] };
    expect(localization.tickmarksPriceFormatter([0, 100, 200])).toEqual(['$0', '$100', '$200']);
    expect(localization.tickmarksPriceFormatter([0.2, 0.4])).toEqual(['$0.20', '$0.40']);
  });

  it('re-themes without rebuilding and cleans up', () => {
    const { unmount } = renderChart();
    act(() => {
      window.dispatchEvent(new CustomEvent('cp-themechange'));
    });
    expect(chartMock.charts).toHaveLength(1);
    expect(chartMock.series[0]?.applyOptions).toHaveBeenCalled();
    unmount();
    expect(chartMock.remove).toHaveBeenCalledTimes(1);
  });

  it('has an empty state and draws no chart', () => {
    renderChart({ data: [] });
    expect(screen.getByRole('img', { name: 'Spending by day' })).toHaveTextContent('No data yet');
    expect(chartMock.charts).toHaveLength(0);
  });
});
