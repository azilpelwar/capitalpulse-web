import { useEffect, useRef } from 'react';
import {
  AreaSeries,
  ColorType,
  createChart,
  CrosshairMode,
  LineSeries,
  LineStyle,
  type AutoscaleInfo,
  type BarPrice,
  type IChartApi,
  type MouseEventParams,
} from 'lightweight-charts';
import type { NetWorthPoint } from '@/types/analytics';
import {
  formatDistinctAxisTicks,
  formatExactAxisValue,
} from '@/design/charts/axisTicks';
import { getChartColors, getTimeSeriesTheme } from '@/design/charts/chartTheme';
import { AMOUNTS_EVENT } from '@/design/amountVisibility';

/**
 * TradingView Lightweight Charts area series, themed to CapitalPulse tokens.
 * `data`: [{ time: 'YYYY-MM-DD' | unix, value: number }, ...]
 *
 * Opt-in props (`valueFormat`, `indianAxis`, `pointMarkers`, `ariaLabel`,
 * `secondaryData`) default to today's Overview behaviour when omitted.
 */
interface TimeSeriesChartProps {
  data?: NetWorthPoint[];
  height?: number;
  positive?: boolean;
  currency?: string;
  className?: string;
  /** Default `'currency'` — Overview behaviour. */
  valueFormat?: 'currency' | 'percent' | 'number';
  /** When true + INR + currency format, axis ticks use L/Cr. Default false. */
  indianAxis?: boolean;
  /** When true, show point markers (single-point dots). Default false. */
  pointMarkers?: boolean;
  /** When set, container gets role="img" + aria-label. */
  ariaLabel?: string;
  /**
   * Optional second line series (e.g. benchmark %). Drawn only when provided
   * and non-empty. Default undefined — Overview unchanged.
   */
  secondaryData?: NetWorthPoint[];
  /**
   * Called with the point under the crosshair (mouse move, or a tap / click on
   * touch screens), and with null when the pointer leaves. Lets the caller print
   * the hovered date and value outside the canvas. Default undefined.
   */
  onHover?: (point: NetWorthPoint | null) => void;
  /**
   * The values are public (a share price), not the user's money: the axis and
   * the crosshair keep their numbers while amounts are hidden. Default false.
   */
  publicValues?: boolean;
  /**
   * A dashed level across the chart (the user's average cost on a price
   * chart). `inScale` stretches the axis to keep it in view. Default none.
   */
  priceLine?: { value: number; title?: string; inScale?: boolean } | null;
  /** Less chrome for a narrow panel: no vertical grid, smaller text. Default false. */
  compact?: boolean;
}

/** Lightweight Charts hands the time back as given (string), a unix time, or a business day. */
function timeKey(time: unknown): string | null {
  if (typeof time === 'string') return time;
  if (typeof time === 'number') return new Date(time * 1000).toISOString().slice(0, 10);
  if (time && typeof time === 'object' && 'year' in time && 'month' in time && 'day' in time) {
    const t = time as { year: number; month: number; day: number };
    return `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
  }
  return null;
}

export function TimeSeriesChart({
  data = [],
  height = 280,
  positive = true,
  currency = 'USD',
  className = '',
  valueFormat = 'currency',
  indianAxis = false,
  pointMarkers = false,
  ariaLabel,
  secondaryData,
  onHover,
  publicValues = false,
  priceLine = null,
  compact = false,
}: TimeSeriesChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  // A ref, so a new callback identity does not rebuild the chart.
  const onHoverRef = useRef(onHover);
  useEffect(() => {
    onHoverRef.current = onHover;
  }, [onHover]);
  const hoverEnabled = onHover != null;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const theme = getTimeSeriesTheme({ positive });
    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: theme.background },
        textColor: theme.text,
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: compact ? 11 : 12,
      },
      grid: {
        vertLines: { color: theme.grid, style: 0, visible: !compact },
        horzLines: { color: theme.grid, style: 0, visible: true },
      },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: {
          color: theme.crosshair,
          width: 1,
          style: 2,
          labelBackgroundColor: theme.border,
        },
        horzLine: {
          color: theme.crosshair,
          width: 1,
          style: 2,
          labelBackgroundColor: theme.border,
        },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.12, bottom: 0.08 },
      },
      timeScale: {
        borderVisible: false,
        fixLeftEdge: true,
        fixRightEdge: true,
      },
      handleScroll: false,
      handleScale: false,
      localization: {
        // Distinct adjacent labels: bump compact precision, else blank dupes.
        tickmarksPriceFormatter: (priceValue: BarPrice[]) =>
          formatDistinctAxisTicks(
            priceValue.map((price) => Number(price)),
            currency,
            valueFormat,
            indianAxis,
            publicValues,
          ),
      },
    });

    const series = chart.addSeries(AreaSeries, {
      lineColor: theme.line,
      topColor: theme.areaTop,
      bottomColor: theme.areaBottom,
      lineWidth: 2,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 4,
      priceLineVisible: false,
      lastValueVisible: true,
      pointMarkersVisible: pointMarkers,
    });

    const priceFormat = {
      type: 'custom' as const,
      formatter: (price: number) =>
        formatExactAxisValue(price, currency, valueFormat, publicValues),
      minMove: valueFormat === 'number' ? 0.0001 : 0.01,
    };

    series.applyOptions({ priceFormat });

    if (data.length) {
      series.setData(data);
    }

    const level = priceLine && Number.isFinite(priceLine.value) ? priceLine : null;
    if (level) {
      series.createPriceLine({
        price: level.value,
        color: theme.text,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: level.title ?? '',
      });
      if (level.inScale) {
        // The level is part of what the chart says, so the axis makes room for it.
        series.applyOptions({
          autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => {
            const info = original();
            if (!info?.priceRange) return info;
            const { minValue, maxValue } = info.priceRange;
            // A little air past the level, so it does not sit on the edge of the chart.
            const air = (Math.max(maxValue, level.value) - Math.min(minValue, level.value)) * 0.06;
            return {
              ...info,
              priceRange: {
                minValue: level.value < minValue ? level.value - air : minValue,
                maxValue: level.value > maxValue ? level.value + air : maxValue,
              },
            };
          },
        });
      }
    }

    let secondarySeries: ReturnType<typeof chart.addSeries> | null = null;
    if (secondaryData && secondaryData.length > 0) {
      const colors = getChartColors();
      secondarySeries = chart.addSeries(LineSeries, {
        color: colors.accent,
        lineWidth: 2,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 3,
        priceLineVisible: false,
        lastValueVisible: true,
      });
      secondarySeries.applyOptions({ priceFormat });
      secondarySeries.setData(secondaryData);
    }

    if (data.length || (secondaryData && secondaryData.length > 0)) {
      chart.timeScale().fitContent();
    }

    chartRef.current = chart;

    const reportHover = (param: MouseEventParams) => {
      const notify = onHoverRef.current;
      if (!notify) return;
      const time = timeKey(param.time);
      const point = param.seriesData.get(series);
      if (time == null || !point || !('value' in point) || typeof point.value !== 'number') {
        notify(null);
        return;
      }
      notify({ time, value: point.value });
    };
    if (hoverEnabled) {
      chart.subscribeCrosshairMove(reportHover);
      // Touch screens: a tap reports the nearest point (no hover there).
      chart.subscribeClick(reportHover);
    }

    // The TradingView logo is a link lying over the plot. The pointer "leaves" the
    // canvas there, so the crosshair and the hovered day would drop out and come
    // back around it. Keep reading the day under the pointer; the link still works.
    const valueByTime = new Map(data.map((point) => [timeKey(point.time), point.value]));
    const onOverlayMove = (event: MouseEvent) => {
      const overlay = event.target instanceof Element ? event.target.closest('a') : null;
      if (!overlay) return;
      const time = chart.timeScale().coordinateToTime(event.clientX - el.getBoundingClientRect().left);
      const day = timeKey(time);
      const value = valueByTime.get(day);
      if (time == null || day == null || value == null) return;
      // Placing the crosshair ourselves raises no crosshair event, so report it too.
      chart.setCrosshairPosition(value, time, series);
      onHoverRef.current?.({ time: day, value });
    };
    const onLeave = () => {
      chart.clearCrosshairPosition();
      onHoverRef.current?.(null);
    };
    el.addEventListener('mousemove', onOverlayMove);
    el.addEventListener('mouseleave', onLeave);

    const ro = new ResizeObserver(() => {
      if (!containerRef.current || !chartRef.current) return;
      chartRef.current.applyOptions({ width: containerRef.current.clientWidth });
    });
    ro.observe(el);

    const onTheme = () => {
      const next = getTimeSeriesTheme({ positive });
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: next.background },
          textColor: next.text,
        },
        grid: {
          vertLines: { color: next.grid },
          horzLines: { color: next.grid },
        },
      });
      series.applyOptions({
        lineColor: next.line,
        topColor: next.areaTop,
        bottomColor: next.areaBottom,
      });
      if (secondarySeries) {
        const colors = getChartColors();
        secondarySeries.applyOptions({ color: colors.accent });
      }
    };

    // ThemeProvider sets <html data-theme> first, then fires this event.
    window.addEventListener('cp-themechange', onTheme);

    // Hide-amounts toggle: the formatters read the flag at draw time, so
    // re-applying them is enough to redraw axis and crosshair labels.
    const onAmounts = () => {
      chart.applyOptions({ localization: chart.options().localization });
      series.applyOptions({ priceFormat });
      secondarySeries?.applyOptions({ priceFormat });
    };
    window.addEventListener(AMOUNTS_EVENT, onAmounts);

    return () => {
      window.removeEventListener('cp-themechange', onTheme);
      window.removeEventListener(AMOUNTS_EVENT, onAmounts);
      el.removeEventListener('mousemove', onOverlayMove);
      el.removeEventListener('mouseleave', onLeave);
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [
    data,
    height,
    positive,
    currency,
    valueFormat,
    indianAxis,
    pointMarkers,
    secondaryData,
    hoverEnabled,
    publicValues,
    priceLine,
    compact,
  ]);

  if (!data.length) {
    return (
      <div
        className={`flex items-center justify-center text-sm text-cp-muted border border-cp-border rounded-cp bg-cp-canvas ${className}`}
        style={{ height }}
        {...(ariaLabel
          ? { role: 'img' as const, 'aria-label': ariaLabel }
          : {})}
      >
        No trend data yet
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ height }}
      {...(ariaLabel
        ? { role: 'img' as const, 'aria-label': ariaLabel }
        : {})}
    />
  );
}
