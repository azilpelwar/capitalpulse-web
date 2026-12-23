import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, cleanup } from '@testing-library/react';
import { setAmountsHidden } from '@/design/amountVisibility';

const seriesApplyOptions = vi.fn();
const setData = vi.fn();
const fitContent = vi.fn();
const remove = vi.fn();
const chartApplyOptions = vi.fn();

const createPriceLine = vi.fn();
const addSeries = vi.fn((_def: unknown, opts: unknown) => {
  void _def;
  void opts;
  return {
    applyOptions: seriesApplyOptions,
    setData,
    createPriceLine,
  };
});

const subscribeCrosshairMove = vi.fn();
const subscribeClick = vi.fn();

const setCrosshairPosition = vi.fn();
const clearCrosshairPosition = vi.fn();
const coordinateToTime = vi.fn((x: number) => (x >= 0 && x < 100 ? '2026-12-02' : null));

const createChart = vi.fn((_el: unknown, opts: unknown) => {
  void _el;
  void opts;
  return {
    subscribeCrosshairMove,
    subscribeClick,
    addSeries,
    applyOptions: chartApplyOptions,
    setCrosshairPosition,
    clearCrosshairPosition,
    timeScale: () => ({ fitContent, coordinateToTime }),
    remove,
  };
});

vi.mock('lightweight-charts', () => ({
  AreaSeries: { id: 'AreaSeries' },
  LineSeries: { id: 'LineSeries' },
  LineStyle: { Dashed: 2 },
  ColorType: { Solid: 'solid' },
  CrosshairMode: { Magnet: 0 },
  createChart: (el: unknown, opts: unknown) => createChart(el, opts),
}));

vi.mock('@/design/charts/chartTheme', () => ({
  getTimeSeriesTheme: () => ({
    background: 'card',
    text: 'muted',
    border: 'border',
    grid: 'grid',
    line: 'line',
    areaTop: 'top',
    areaBottom: 'bottom',
    crosshair: 'cross',
  }),
  getChartColors: () => ({
    canvas: 'canvas',
    card: 'card',
    border: 'border',
    text: 'text',
    muted: 'muted',
    accent: 'accent',
    gain: 'gain',
    loss: 'loss',
  }),
}));

import { TimeSeriesChart } from '@/design/charts/TimeSeriesChart';

function mockMatchMedia(): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function lastCreateOpts(): Record<string, unknown> {
  const call = createChart.mock.calls.at(-1);
  expect(call).toBeTruthy();
  return call![1] as Record<string, unknown>;
}

function lastSeriesOpts(): Record<string, unknown> {
  const call = addSeries.mock.calls.at(-1);
  expect(call).toBeTruthy();
  return call![1] as Record<string, unknown>;
}

describe('TimeSeriesChart backward-compatible defaults', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMatchMedia();
    global.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });

  afterEach(() => {
    cleanup();
  });

  it('passes the same createChart/addSeries options as before when no new props are set', () => {
    render(
      <TimeSeriesChart
        data={[{ time: '2026-10-01', value: 100 }]}
        currency="USD"
        positive
      />,
    );

    expect(createChart).toHaveBeenCalledTimes(1);
    const chartOpts = lastCreateOpts();
    expect(chartOpts.handleScroll).toBe(false);
    expect(chartOpts.handleScale).toBe(false);
    expect((chartOpts.layout as { fontFamily: string }).fontFamily).toBe(
      'Inter, system-ui, sans-serif',
    );

    expect(addSeries).toHaveBeenCalledTimes(1);
    const seriesOpts = lastSeriesOpts();
    expect(seriesOpts).toMatchObject({
      lineWidth: 2,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 4,
      priceLineVisible: false,
      lastValueVisible: true,
      pointMarkersVisible: false,
    });

    expect(seriesApplyOptions).toHaveBeenCalled();
    const priceFormat = (
      seriesApplyOptions.mock.calls[0]![0] as {
        priceFormat: {
          type: string;
          minMove: number;
          formatter: (n: number) => string;
        };
      }
    ).priceFormat;
    expect(priceFormat.type).toBe('custom');
    expect(priceFormat.minMove).toBe(0.01);
    expect(priceFormat.formatter(1234.5)).toBe('$1,234.50');

    const localization = chartOpts.localization as {
      tickmarksPriceFormatter: (prices: number[]) => string[];
    };
    expect(localization.tickmarksPriceFormatter([10000])).toEqual(['$10K']);
    // Adjacent million ticks must not all collapse to $1M (#19).
    expect(
      localization.tickmarksPriceFormatter([1_000_000, 1_200_000, 1_400_000]),
    ).toEqual(['$1M', '$1.2M', '$1.4M']);
  });

  it('formats percent valueFormat on axis and price', () => {
    render(
      <TimeSeriesChart
        data={[{ time: '2026-10-01', value: 12.34 }]}
        valueFormat="percent"
      />,
    );

    const priceFormat = (
      seriesApplyOptions.mock.calls[0]![0] as {
        priceFormat: { formatter: (n: number) => string };
      }
    ).priceFormat;
    expect(priceFormat.formatter(12.345)).toBe('12.35%');

    const chartOpts = lastCreateOpts();
    const localization = chartOpts.localization as {
      tickmarksPriceFormatter: (prices: number[]) => string[];
    };
    expect(localization.tickmarksPriceFormatter([12.34])).toEqual(['12.3%']);
  });

  it('uses indian compact on axis ticks only; tooltips keep full en-IN grouping (D6)', () => {
    render(
      <TimeSeriesChart
        data={[{ time: '2026-10-01', value: 98355000 }]}
        currency="INR"
        indianAxis
      />,
    );

    const chartOpts = lastCreateOpts();
    const localization = chartOpts.localization as {
      tickmarksPriceFormatter: (prices: number[]) => string[];
    };
    // Axis: L/Cr compact
    expect(localization.tickmarksPriceFormatter([98355000])).toEqual(['₹9.8Cr']);
    expect(localization.tickmarksPriceFormatter([45000])).toEqual(['₹45,000']);
    expect(localization.tickmarksPriceFormatter([1234567])).toEqual(['₹12.3L']);
    // ₹100L rolls over to ₹1Cr; adjacent ticks stay distinct (#19).
    expect(
      localization.tickmarksPriceFormatter([9_950_000, 9_995_000, 12_000_000]),
    ).toEqual(['₹99.5L', '₹1Cr', '₹1.2Cr']);
    expect(
      localization.tickmarksPriceFormatter([9_995_000, 10_000_000]),
    ).toEqual(['₹99.95L', '₹1Cr']);

    // Tooltip / price format: full Indian digit grouping
    const priceFormat = (
      seriesApplyOptions.mock.calls[0]![0] as {
        priceFormat: { formatter: (n: number) => string };
      }
    ).priceFormat;
    expect(priceFormat.formatter(1234567.89)).toBe('₹12,34,567.89');
    expect(priceFormat.formatter(98355000)).toBe('₹9,83,55,000.00');
  });

  it('adds a LineSeries only when secondaryData is provided', () => {
    const { unmount } = render(
      <TimeSeriesChart data={[{ time: '2026-10-01', value: 1 }]} />,
    );
    expect(addSeries).toHaveBeenCalledTimes(1);
    unmount();
    vi.clearAllMocks();

    render(
      <TimeSeriesChart
        data={[
          { time: '2026-07-01', value: 0 },
          { time: '2026-10-01', value: 7.4 },
        ]}
        secondaryData={[
          { time: '2026-07-01', value: 0 },
          { time: '2026-10-01', value: 4.9 },
        ]}
        valueFormat="percent"
      />,
    );
    expect(addSeries).toHaveBeenCalledTimes(2);
    expect(addSeries.mock.calls[1]![0]).toEqual({ id: 'LineSeries' });
  });

  it('sets pointMarkersVisible when pointMarkers is true', () => {
    render(
      <TimeSeriesChart
        data={[{ time: '2026-10-01', value: 1 }]}
        pointMarkers
      />,
    );

    expect(lastSeriesOpts().pointMarkersVisible).toBe(true);
  });

  it('sets role=img and aria-label when ariaLabel is provided', () => {
    const { container } = render(
      <TimeSeriesChart
        data={[{ time: '2026-10-01', value: 1 }]}
        ariaLabel="Net worth summary"
      />,
    );
    const el = container.querySelector('[role="img"]');
    expect(el).toHaveAttribute('aria-label', 'Net worth summary');
  });
  it('does not subscribe to the crosshair unless onHover is given', () => {
    render(<TimeSeriesChart data={[{ time: '2026-10-01', value: 1 }]} />);
    expect(subscribeCrosshairMove).not.toHaveBeenCalled();
    expect(subscribeClick).not.toHaveBeenCalled();
  });

  it('reports the hovered or tapped point through onHover, and null when the pointer leaves', () => {
    const onHover = vi.fn();
    render(<TimeSeriesChart data={[{ time: '2026-10-01', value: 120 }]} onHover={onHover} />);

    expect(subscribeCrosshairMove).toHaveBeenCalledTimes(1);
    expect(subscribeClick).toHaveBeenCalledTimes(1);
    const series = addSeries.mock.results[0]!.value;
    const move = subscribeCrosshairMove.mock.calls[0]![0] as (param: unknown) => void;
    const tap = subscribeClick.mock.calls[0]![0] as (param: unknown) => void;

    move({ time: '2026-10-01', seriesData: new Map([[series, { time: '2026-10-01', value: 120 }]]) });
    expect(onHover).toHaveBeenLastCalledWith({ time: '2026-10-01', value: 120 });

    move({ time: undefined, seriesData: new Map() });
    expect(onHover).toHaveBeenLastCalledWith(null);

    tap({ time: { year: 2026, month: 10, day: 1 }, seriesData: new Map([[series, { value: 120 }]]) });
    expect(onHover).toHaveBeenLastCalledWith({ time: '2026-10-01', value: 120 });
  });

  it('draws a dashed level and stretches the axis to keep it in view', () => {
    render(
      <TimeSeriesChart
        data={[{ time: '2026-10-01', value: 120 }, { time: '2026-10-02', value: 130 }]}
        priceLine={{ value: 90, title: 'Avg cost', inScale: true }}
      />,
    );
    expect(createPriceLine).toHaveBeenCalledWith(expect.objectContaining({ price: 90, lineStyle: 2, title: 'Avg cost' }));
    const withProvider = seriesApplyOptions.mock.calls.map((call) => call[0] as { autoscaleInfoProvider?: (original: () => unknown) => { priceRange: { minValue: number; maxValue: number } } }).find((options) => options.autoscaleInfoProvider);
    const range = withProvider?.autoscaleInfoProvider?.(() => ({ priceRange: { minValue: 120, maxValue: 130 } }));
    // 90 is below the prices: the axis reaches it, with a little air past it.
    expect(range?.priceRange.maxValue).toBe(130);
    expect(range?.priceRange.minValue).toBeCloseTo(87.6, 5);
  });

  it('draws no level unless one is given', () => {
    render(<TimeSeriesChart data={[{ time: '2026-10-01', value: 120 }]} />);
    expect(createPriceLine).not.toHaveBeenCalled();
  });

  it('keeps public values readable on the axis while amounts are hidden', () => {
    setAmountsHidden(true);
    try {
      render(<TimeSeriesChart data={[{ time: '2026-10-01', value: 120 }]} publicValues />);
      const options = createChart.mock.calls[0]![1] as { localization: { tickmarksPriceFormatter: (values: number[]) => string[] } };
      expect(options.localization.tickmarksPriceFormatter([120, 130])).toEqual(['$120.00', '$130.00']);
      const format = seriesApplyOptions.mock.calls.map((call) => call[0] as { priceFormat?: { formatter: (price: number) => string } }).find((o) => o.priceFormat);
      expect(format?.priceFormat?.formatter(120)).toBe('$120.00');
    } finally {
      // Unmount first: the chart listens for this change.
      cleanup();
      setAmountsHidden(false);
    }
  });
});

describe('TimeSeriesChart under the logo link', () => {
  const data = [
    { time: '2026-12-01', value: 10 },
    { time: '2026-12-02', value: 20 },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    mockMatchMedia();
    global.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });
  afterEach(cleanup);

  it('keeps the crosshair on the day under the pointer, and clears it on leaving the chart', () => {
    const onHover = vi.fn();
    const { container } = render(<TimeSeriesChart data={data} onHover={onHover} />);
    const el = container.firstElementChild!;
    // Lightweight Charts puts its logo link inside the container.
    const logo = document.createElement('a');
    el.appendChild(logo);

    fireEvent.mouseMove(logo, { clientX: 40 });
    expect(setCrosshairPosition).toHaveBeenCalledWith(20, '2026-12-02', expect.anything());
    expect(onHover).toHaveBeenLastCalledWith({ time: '2026-12-02', value: 20 });

    fireEvent.mouseMove(el, { clientX: 40 });
    expect(setCrosshairPosition).toHaveBeenCalledTimes(1);

    fireEvent.mouseLeave(el);
    expect(clearCrosshairPosition).toHaveBeenCalled();
    expect(onHover).toHaveBeenLastCalledWith(null);
  });
});
