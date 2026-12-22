import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  AreaSeries,
  ColorType,
  createChart,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  type BarPrice,
  type IChartApi,
  type ISeriesApi,
  type MouseEventParams,
  type SeriesType,
  type Time,
} from 'lightweight-charts';
import { getChartColors, getDataColor } from '@/design/charts/chartTheme';
import { AMOUNTS_EVENT } from '@/design/amountVisibility';
import { dataColorVar, type DataSlot } from '@/design/dataColors';
import { withAlpha } from '@/design/tokens';
import { useAmountsHidden } from '@/contexts/useAmountsHidden';

export interface TimeBarDatum {
  /** Calendar day `YYYY-MM-DD` the mark sits on (first day of a week or month bucket). Ascending, unique. */
  time: string;
  /** What the read-out calls this mark ("Dec 12, 2026", "Dec 8 – Dec 14, 2026"). */
  title: string;
  value: number;
  /** Comparison value for the same slot (previous period). */
  compare?: number | null;
  /** Extra fact for the read-out ("3 purchases"). */
  note?: string | null;
  /** Axis label, used only when `customTicks` is on ("Dec 8", "Dec"). */
  label?: string;
}

/** What the read-out shows while no mark is active (the whole range). */
export interface TimeBarSummary {
  title: string;
  value: number;
  compare?: number | null;
  note?: string | null;
}

export interface TimeBarDifference {
  text: string;
  tone?: 'gain' | 'loss' | 'neutral';
}

interface TimeBarChartProps {
  data: readonly TimeBarDatum[];
  /** Names the chart for screen readers ("Spending by day"). */
  ariaLabel: string;
  /**
   * Formats every number in the read-out and the data table. For money pass a
   * shared masking formatter so "hide amounts" works.
   */
  formatValue: (value: number) => string;
  /**
   * Shorter format for the price axis ("$300"). Defaults to `formatValue`, which is
   * also used whenever two neighbouring ticks would read the same.
   */
  formatAxisValue?: (value: number) => string;
  /** `histogram`: one bar per mark. `area`: a filled line (running totals). Default `histogram`. */
  variant?: 'histogram' | 'area';
  /** Data colour of the main series. Default slot 1. */
  slot?: DataSlot;
  /** Read-out / table name of the main series ("December"). */
  seriesLabel: string;
  /** Name of the comparison series ("November"). The comparison is drawn as a muted line. */
  compareLabel?: string;
  /** Shown in the read-out while the pointer is away. */
  summary?: TimeBarSummary;
  /** Words for "value against compare". Default: a signed amount. Return null to leave it out. */
  describeDifference?: (value: number, compare: number) => TimeBarDifference | null;
  /** Use each datum's `label` on the time axis instead of the library's date labels. */
  customTicks?: boolean;
  height?: number;
  className?: string;
}

const TONE_CLASS: Record<NonNullable<TimeBarDifference['tone']>, string> = {
  gain: 'text-cp-gain',
  loss: 'text-cp-loss',
  neutral: 'text-cp-muted',
};

function timeKey(time: unknown): string | null {
  if (typeof time === 'string') return time;
  if (typeof time === 'number') return new Date(time * 1000).toISOString().slice(0, 10);
  if (time && typeof time === 'object' && 'year' in time && 'month' in time && 'day' in time) {
    const t = time as { year: number; month: number; day: number };
    return `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
  }
  return null;
}

const clampValue = (n: number | null | undefined) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);

function resolveTheme(slot: DataSlot) {
  const c = getChartColors();
  const main = getDataColor(slot);
  return {
    background: c.card,
    text: c.muted,
    border: c.border,
    grid: withAlpha(c.border, 0.65),
    crosshair: c.muted,
    main,
    areaTop: withAlpha(main, 0.22),
    areaBottom: withAlpha(main, 0.02),
    compare: getDataColor('other'),
  };
}

/**
 * Amounts over time on TradingView Lightweight Charts: histogram bars (or a
 * filled line) with the previous period as a muted line, a crosshair that
 * follows the pointer, and a read-out row above the plot with the date, both
 * amounts, the difference and a note.
 *
 * Mouse: move over the plot. Touch: tap or drag sideways. Keyboard: focus the
 * chart and use the arrow keys (Home / End jump, Escape clears). Screen
 * readers get the same numbers as a table. Values below zero draw as zero.
 * The library draws without animation, so there is no motion to reduce.
 */
export function TimeBarChart({
  data,
  ariaLabel,
  formatValue,
  formatAxisValue,
  variant = 'histogram',
  slot = 1,
  seriesLabel,
  compareLabel,
  summary,
  describeDifference,
  customTicks = false,
  height = 240,
  className = '',
}: TimeBarChartProps) {
  // Re-render when "hide amounts" flips, so the read-out and the table are formatted again.
  useAmountsHidden();
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
  /** Touch and keyboard selections stay until changed; a mouse selection ends when the pointer leaves. */
  const stickyRef = useRef(false);
  const [activeTime, setActiveTime] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const hintId = useId();
  /** Redraws the bars with the active one emphasised (set while a chart exists). */
  const paintRef = useRef<(activeKey: string | null) => void>(() => {});
  const activeRef = useRef<string | null>(null);

  const formatRef = useRef(formatValue);
  const axisFormatRef = useRef(formatAxisValue);
  const dataRef = useRef(data);
  useEffect(() => {
    formatRef.current = formatValue;
    axisFormatRef.current = formatAxisValue;
    dataRef.current = data;
  }, [formatValue, formatAxisValue, data]);

  const hasCompare = data.some((d) => d.compare != null);
  const activeIndex = activeTime === null ? -1 : data.findIndex((d) => d.time === activeTime);
  const active = activeIndex >= 0 ? data[activeIndex] : undefined;

  /** Select a mark from touch or keyboard and draw the crosshair on it. */
  const select = (index: number | null) => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    const datum = index === null ? undefined : dataRef.current[index];
    if (!datum) {
      stickyRef.current = false;
      setActiveTime(null);
      chart?.clearCrosshairPosition();
      return;
    }
    stickyRef.current = true;
    setActiveTime(datum.time);
    if (chart && series) chart.setCrosshairPosition(clampValue(datum.value), datum.time as Time, series);
  };
  const selectRef = useRef(select);
  useEffect(() => {
    selectRef.current = select;
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || data.length === 0) return undefined;

    const theme = resolveTheme(slot);
    const labels = new Map(data.map((d) => [d.time, d.label ?? d.title]));
    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: theme.background },
        textColor: theme.text,
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: 12,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: theme.grid, style: 0, visible: true },
      },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: { color: theme.crosshair, width: 1, style: 2, labelVisible: false },
        // The amounts are in the read-out; a price line would snap to one of the two series only.
        horzLine: { visible: false, labelVisible: false },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.12, bottom: 0 },
      },
      timeScale: {
        borderVisible: false,
        ...(customTicks
          ? { tickMarkFormatter: (time: Time) => labels.get(timeKey(time) ?? '') ?? '' }
          : {}),
      },
      handleScroll: false,
      handleScale: false,
      localization: {
        tickmarksPriceFormatter: (prices: BarPrice[]) => {
          const values = prices.map(Number);
          const short = values.map((value) => (axisFormatRef.current ?? formatRef.current)(value));
          // Rounded labels that repeat say less than the exact ones.
          return new Set(short).size === short.length ? short : values.map((value) => formatRef.current(value));
        },
      },
    });

    const priceFormat = {
      type: 'custom' as const,
      formatter: (price: number) => formatRef.current(price),
      minMove: 0.01,
    };

    const series: ISeriesApi<SeriesType> =
      variant === 'area'
        ? chart.addSeries(AreaSeries, {
            lineColor: theme.main,
            topColor: theme.areaTop,
            bottomColor: theme.areaBottom,
            lineWidth: 2,
            crosshairMarkerVisible: true,
            crosshairMarkerRadius: 4,
            priceLineVisible: false,
            lastValueVisible: false,
            priceFormat,
          })
        : chart.addSeries(HistogramSeries, {
            color: theme.main,
            priceLineVisible: false,
            lastValueVisible: false,
            priceFormat,
          });
    series.setData(data.map((d) => ({ time: d.time as Time, value: clampValue(d.value) })));
    paintRef.current = (activeKey: string | null) => {
      if (variant === 'area') return;
      // The bar under the crosshair keeps its colour; the others step back.
      const current = resolveTheme(slot);
      const dim = withAlpha(current.main, 0.45);
      series.setData(
        dataRef.current.map((d) => ({
          time: d.time as Time,
          value: clampValue(d.value),
          ...(activeKey !== null && d.time !== activeKey ? { color: dim } : {}),
        })),
      );
    };

    let compareSeries: ISeriesApi<SeriesType> | null = null;
    const compareData = data.filter((d) => d.compare != null);
    if (compareData.length > 0) {
      compareSeries = chart.addSeries(LineSeries, {
        color: theme.compare,
        lineWidth: 2,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 3,
        priceLineVisible: false,
        lastValueVisible: false,
        priceFormat,
      });
      compareSeries.setData(compareData.map((d) => ({ time: d.time as Time, value: clampValue(d.compare) })));
    }

    const fit = () => {
      // Whole bars at both ends: half a slot of room before the first and after the last mark.
      if (variant === 'area') chart.timeScale().fitContent();
      else chart.timeScale().setVisibleLogicalRange({ from: -0.5, to: data.length - 0.5 });
    };
    fit();
    chartRef.current = chart;
    seriesRef.current = series;

    const onCrosshair = (param: MouseEventParams) => {
      const time = timeKey(param.time);
      if (time !== null) {
        setActiveTime(time);
        return;
      }
      // The pointer left the plot. A touch or keyboard selection stays.
      if (!stickyRef.current) setActiveTime(null);
    };
    chart.subscribeCrosshairMove(onCrosshair);
    chart.subscribeClick(onCrosshair);

    // Touch: tap or drag sideways to move the crosshair (the library only does this after a long press).
    const indexAt = (clientX: number): number | null => {
      const rect = el.getBoundingClientRect();
      const logical = chart.timeScale().coordinateToLogical(clientX - rect.left);
      if (logical === null) return null;
      return Math.min(dataRef.current.length - 1, Math.max(0, Math.round(logical)));
    };
    const onTouch = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      const index = indexAt(touch.clientX);
      if (index !== null) selectRef.current(index);
    };
    const onMouseEnter = () => {
      stickyRef.current = false;
    };
    el.addEventListener('touchstart', onTouch, { passive: true });
    el.addEventListener('touchmove', onTouch, { passive: true });
    el.addEventListener('mouseenter', onMouseEnter);

    const ro = new ResizeObserver(() => {
      if (!containerRef.current || !chartRef.current) return;
      chartRef.current.applyOptions({ width: containerRef.current.clientWidth });
      fit();
    });
    ro.observe(el);

    const onTheme = () => {
      const next = resolveTheme(slot);
      chart.applyOptions({
        layout: { background: { type: ColorType.Solid, color: next.background }, textColor: next.text },
        grid: { horzLines: { color: next.grid } },
        crosshair: {
          vertLine: { color: next.crosshair },
        },
      });
      series.applyOptions(
        variant === 'area'
          ? { lineColor: next.main, topColor: next.areaTop, bottomColor: next.areaBottom }
          : { color: next.main },
      );
      compareSeries?.applyOptions({ color: next.compare });
      paintRef.current(activeRef.current);
    };
    window.addEventListener('cp-themechange', onTheme);

    // Hide-amounts toggle: the formatters read the flag at draw time, so re-applying them redraws the labels.
    const onAmounts = () => {
      chart.applyOptions({ localization: chart.options().localization });
      series.applyOptions({ priceFormat });
      compareSeries?.applyOptions({ priceFormat });
    };
    window.addEventListener(AMOUNTS_EVENT, onAmounts);

    return () => {
      window.removeEventListener('cp-themechange', onTheme);
      window.removeEventListener(AMOUNTS_EVENT, onAmounts);
      el.removeEventListener('touchstart', onTouch);
      el.removeEventListener('touchmove', onTouch);
      el.removeEventListener('mouseenter', onMouseEnter);
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      paintRef.current = () => {};
    };
  }, [data, height, variant, slot, customTicks]);

  useEffect(() => {
    activeRef.current = activeTime;
    paintRef.current(activeTime);
  }, [activeTime]);

  const difference = (value: number, compare: number | null | undefined): TimeBarDifference | null => {
    if (compare == null) return null;
    const a = clampValue(value);
    const b = clampValue(compare);
    if (describeDifference) return describeDifference(a, b);
    const diff = a - b;
    if (Math.abs(diff) < 0.005) return { text: 'no change', tone: 'neutral' };
    return { text: `${diff > 0 ? '+' : '−'}${formatValue(Math.abs(diff))}`, tone: 'neutral' };
  };

  const describe = (datum: TimeBarDatum | TimeBarSummary): string => {
    const parts = [`${datum.title}: ${seriesLabel} ${formatValue(clampValue(datum.value))}`];
    if (datum.compare != null) {
      parts.push(`${compareLabel ?? 'Comparison'} ${formatValue(clampValue(datum.compare))}`);
      const diff = difference(datum.value, datum.compare);
      if (diff) parts.push(diff.text);
    }
    if (datum.note) parts.push(datum.note);
    return parts.join(', ');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (data.length === 0) return;
    const last = data.length - 1;
    let next: number | null;
    switch (event.key) {
      case 'ArrowRight':
        next = activeIndex < 0 ? 0 : Math.min(last, activeIndex + 1);
        break;
      case 'ArrowLeft':
        next = activeIndex < 0 ? last : Math.max(0, activeIndex - 1);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      case 'Escape':
        next = null;
        break;
      default:
        return;
    }
    event.preventDefault();
    select(next);
    const datum = next === null ? undefined : data[next];
    setAnnouncement(datum ? describe(datum) : '');
  };

  const shown: TimeBarDatum | TimeBarSummary | undefined = active ?? summary;
  const shownDifference = shown ? difference(shown.value, shown.compare) : null;

  if (data.length === 0) {
    return (
      <div
        role="img"
        aria-label={ariaLabel}
        className={`flex items-center justify-center rounded-cp border border-cp-border bg-cp-canvas text-sm text-cp-muted ${className}`}
        style={{ height }}
      >
        No data yet
      </div>
    );
  }

  let readout: ReactNode;
  if (shown) {
    readout = (
      <>
        <span className="w-full font-medium text-cp-text sm:w-auto" data-readout="title">
          {shown.title}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="h-2 w-2 rounded-sm" style={{ background: dataColorVar(slot) }} />
          {seriesLabel}
          <span className="font-medium text-cp-text tabular-nums" data-readout="value">
            {formatValue(clampValue(shown.value))}
          </span>
        </span>
        {shown.compare != null ? (
          <span className="inline-flex items-center gap-1.5">
            <i aria-hidden="true" className="h-0.5 w-3 bg-cp-data-other" />
            {compareLabel ?? 'Comparison'}
            <span className="text-cp-text tabular-nums" data-readout="compare">
              {formatValue(clampValue(shown.compare))}
            </span>
          </span>
        ) : hasCompare && compareLabel ? (
          <span className="inline-flex items-center gap-1.5">
            <i aria-hidden="true" className="h-0.5 w-3 bg-cp-data-other" />
            {compareLabel}
          </span>
        ) : null}
        {shownDifference ? (
          <span className={`tabular-nums ${TONE_CLASS[shownDifference.tone ?? 'neutral']}`} data-readout="difference">
            {shownDifference.text}
          </span>
        ) : null}
        {shown.note ? <span data-readout="note">{shown.note}</span> : null}
      </>
    );
  } else {
    readout = (
      <>
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="h-2 w-2 rounded-sm" style={{ background: dataColorVar(slot) }} />
          {seriesLabel}
        </span>
        {hasCompare && compareLabel ? (
          <span className="inline-flex items-center gap-1.5">
            <i aria-hidden="true" className="h-0.5 w-3 bg-cp-data-other" />
            {compareLabel}
          </span>
        ) : null}
      </>
    );
  }

  return (
    <div className={`relative w-full min-w-0 ${className}`} data-time-bar-chart={variant}>
      <div
        data-testid="chart-readout"
        data-active={active ? active.time : ''}
        className="mb-2 flex min-h-[3.5rem] flex-wrap content-start items-center gap-x-4 gap-y-1 text-xs text-cp-muted sm:min-h-[2.5rem]"
      >
        {readout}
      </div>
      <div
        role="group"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-roledescription="chart"
        aria-describedby={hintId}
        onKeyDown={onKeyDown}
        className="rounded-cp outline-none focus-visible:ring-2 focus-visible:ring-cp-accent"
      >
        <div
          ref={containerRef}
          aria-hidden="true"
          data-chart-canvas
          className="w-full touch-pan-y select-none"
          style={{ height }}
        />
      </div>
      <p id={hintId} className="sr-only">
        Use the left and right arrow keys to read each value. The same numbers are in the table that follows.
      </p>
      <p className="sr-only" aria-live="polite" data-testid="chart-announcement">
        {announcement}
      </p>
      {/* A table ignores the 1px box of `sr-only`; the wrapper clips it. */}
      <div className="sr-only">
        <table>
          <caption>{ariaLabel}</caption>
          <thead>
            <tr>
              <th scope="col">Period</th>
              <th scope="col">{seriesLabel}</th>
              {hasCompare ? <th scope="col">{compareLabel ?? 'Comparison'}</th> : null}
              <th scope="col">Note</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.time} data-row={d.time}>
                <th scope="row">{d.title}</th>
                <td>{formatValue(clampValue(d.value))}</td>
                {hasCompare ? <td>{d.compare != null ? formatValue(clampValue(d.compare)) : ''}</td> : null}
                <td>{d.note ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
