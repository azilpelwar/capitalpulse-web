/**
 * Stand-in for `lightweight-charts` in jsdom (no canvas there). Use it in a
 * test file with
 *
 *   vi.mock('lightweight-charts', async () =>
 *     (await import('@/test/lightweightChartsMock')).lightweightChartsModule());
 *
 * and read what the component did from `chartMock`.
 */
import { vi } from 'vitest';

type Handler = (param: { time?: unknown; seriesData: Map<unknown, unknown> }) => void;

interface MockSeries {
  type: string;
  options: Record<string, unknown>;
  setData: ReturnType<typeof vi.fn>;
  applyOptions: ReturnType<typeof vi.fn>;
}

export const chartMock = {
  /** One entry per `createChart` call: its options. */
  charts: [] as Record<string, unknown>[],
  series: [] as MockSeries[],
  crosshairHandlers: [] as Handler[],
  clickHandlers: [] as Handler[],
  applyOptions: vi.fn(),
  setCrosshairPosition: vi.fn(),
  clearCrosshairPosition: vi.fn(),
  fitContent: vi.fn(),
  setVisibleLogicalRange: vi.fn(),
  remove: vi.fn(),
  /** Slot width used by `coordinateToLogical` (x / slot). */
  slotWidth: 10,
  /** Pretend the pointer moved over the mark at `time` (undefined: it left the plot). */
  moveCrosshair(time: string | undefined): void {
    for (const handler of [...chartMock.crosshairHandlers]) handler({ time, seriesData: new Map() });
  },
  reset(): void {
    chartMock.charts = [];
    chartMock.series = [];
    chartMock.crosshairHandlers = [];
    chartMock.clickHandlers = [];
    chartMock.slotWidth = 10;
    for (const spy of [
      chartMock.applyOptions,
      chartMock.setCrosshairPosition,
      chartMock.clearCrosshairPosition,
      chartMock.fitContent,
      chartMock.setVisibleLogicalRange,
      chartMock.remove,
    ]) {
      spy.mockClear();
    }
  },
};

export function lightweightChartsModule(): Record<string, unknown> {
  // jsdom has no ResizeObserver; the charts only need it to exist.
  if (typeof globalThis.ResizeObserver === 'undefined') {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  }
  return {
    AreaSeries: { id: 'AreaSeries' },
    LineSeries: { id: 'LineSeries' },
    HistogramSeries: { id: 'HistogramSeries' },
    ColorType: { Solid: 'solid' },
    CrosshairMode: { Magnet: 0 },
    createChart: (_el: unknown, options: Record<string, unknown>) => {
      chartMock.charts.push(options);
      return {
        addSeries: (definition: { id: string }, seriesOptions: Record<string, unknown>) => {
          const series: MockSeries = {
            type: definition.id,
            options: seriesOptions,
            setData: vi.fn(),
            applyOptions: vi.fn(),
          };
          chartMock.series.push(series);
          return series;
        },
        applyOptions: chartMock.applyOptions,
        options: () => options,
        subscribeCrosshairMove: (handler: Handler) => chartMock.crosshairHandlers.push(handler),
        subscribeClick: (handler: Handler) => chartMock.clickHandlers.push(handler),
        setCrosshairPosition: chartMock.setCrosshairPosition,
        clearCrosshairPosition: chartMock.clearCrosshairPosition,
        timeScale: () => ({
          fitContent: chartMock.fitContent,
          setVisibleLogicalRange: chartMock.setVisibleLogicalRange,
          coordinateToLogical: (x: number) => x / chartMock.slotWidth,
        }),
        remove: chartMock.remove,
      };
    },
  };
}
