import { useEffect, useId, useRef, useState } from 'react';
import { labelStep, niceCeil } from '@/design/charts/barScale';
import { useAmountsHidden } from '@/contexts/useAmountsHidden';
import { useElementWidth } from '@/hooks/useElementWidth';

export interface BarDatum {
  /** Stable key (ISO date, month id). */
  key: string;
  /** Short axis label ("12", "Mar"). */
  label: string;
  /** Longer label for the tooltip and screen readers ("12 Dec 2026"). Defaults to `label`. */
  title?: string;
  value: number;
  /** Comparison value for the same slot (last month, last year). */
  compare?: number | null;
  /** Data is missing in this slot: the bar is striped and says so. */
  partial?: boolean;
}

interface BarChartProps {
  data: readonly BarDatum[];
  /**
   * Formats every number the chart prints (axis, tooltip, labels for screen
   * readers). For money pass a shared masking formatter, e.g.
   * `(v) => formatChartMoney(v, currency)`, so "hide amounts" works.
   */
  formatValue: (value: number) => string;
  /** Names the chart for screen readers ("Spending by day"). */
  ariaLabel: string;
  /** Legend / tooltip name of the main series ("This month"). */
  seriesLabel?: string;
  /** Legend / tooltip name of the comparison series ("Last month"). */
  compareLabel?: string;
  height?: number;
  /** CSS colour of the main bars. Use a data colour; defaults to slot 1. */
  color?: string;
  /** Width override; by default the chart fills and follows its container. */
  width?: number;
  className?: string;
}

/** Stripes for a bar whose data is incomplete. */
const stripes = (color: string) => `repeating-linear-gradient(135deg, ${color} 0 3px, transparent 3px 6px)`;

const COMPARE_COLOR = 'var(--cp-data-other)';

/**
 * Vertical bars (daily or monthly), with an optional comparison series.
 * HTML bars, `--cp-*` colours, hover / focus / tap tooltip. Values below zero
 * are drawn as zero: this chart is for amounts such as spending or deposits.
 */
export function BarChart({
  data,
  formatValue,
  ariaLabel,
  seriesLabel,
  compareLabel,
  height = 180,
  color = 'var(--cp-data-1)',
  width: fixedWidth,
  className = '',
}: BarChartProps) {
  // Re-render when "hide amounts" flips, so `formatValue` is asked again even under a memoised parent.
  useAmountsHidden();
  const plotRef = useRef<HTMLDivElement>(null);
  const measured = useElementWidth(plotRef);
  const plotWidth = fixedWidth ?? measured;
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const tooltipId = useId();

  const hasCompare = data.some((d) => d.compare != null);
  const clamp = (n: number | null | undefined) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);
  const max = niceCeil(Math.max(0, ...data.map((d) => Math.max(clamp(d.value), clamp(d.compare)))));
  const step = labelStep(data.length, plotWidth);
  const activeIndex = data.findIndex((d) => d.key === activeKey);
  const active = activeIndex >= 0 ? data[activeIndex] : undefined;

  useEffect(() => {
    if (activeKey === null) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!plotRef.current?.contains(event.target as Node)) setActiveKey(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [activeKey]);

  /** Height as a share of the axis maximum; any value above zero stays visible (2px). */
  const barSize = (n: number | null | undefined) => {
    const v = clamp(n);
    if (v === 0 || max === 0) return { height: '0%' };
    return { height: `${((v / max) * 100).toFixed(2)}%`, minHeight: 2 };
  };

  return (
    <div className={`w-full min-w-0 ${className}`}>
      {(seriesLabel || compareLabel) && (
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-cp-muted">
          {seriesLabel && (
            <span className="inline-flex items-center gap-1.5">
              <i aria-hidden="true" className="h-2 w-2 rounded-sm" style={{ background: color }} />
              {seriesLabel}
            </span>
          )}
          {hasCompare && compareLabel && (
            <span className="inline-flex items-center gap-1.5">
              <i aria-hidden="true" className="h-2 w-2 rounded-sm" style={{ background: COMPARE_COLOR }} />
              {compareLabel}
            </span>
          )}
          {seriesLabel && data.some((d) => d.partial) && (
            <span className="inline-flex items-center gap-1.5">
              <i aria-hidden="true" className="h-2 w-2 rounded-sm" style={{ background: stripes(color) }} />
              {seriesLabel}, incomplete
            </span>
          )}
        </div>
      )}

      <div className="flex min-w-0 gap-2">
        <div
          aria-hidden="true"
          data-axis="y"
          className="flex shrink-0 flex-col justify-between text-right text-[11px] leading-none text-cp-muted"
          style={{ height, minWidth: 36 }}
        >
          <span>{formatValue(max)}</span>
          <span>{formatValue(max / 2)}</span>
          <span>{formatValue(0)}</span>
        </div>

        <div className="min-w-0 flex-1">
          <div
            ref={plotRef}
            role="group"
            aria-label={ariaLabel}
            className="relative"
            style={{ height }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setActiveKey(null);
            }}
          >
            {[0, 50, 100].map((top) => (
              <span
                key={top}
                aria-hidden="true"
                className="absolute left-0 right-0 border-t border-cp-border"
                style={{ top: `${top}%` }}
              />
            ))}
            <div className={`absolute inset-0 flex items-stretch ${data.length > 16 ? 'gap-px' : 'gap-1'}`}>
              {data.map((d) => {
                const title = `${d.title ?? d.label}${d.partial ? ' (incomplete)' : ''}`;
                const parts = [`${title}: ${formatValue(clamp(d.value))}`];
                if (d.compare != null) {
                  parts.push(`${compareLabel ?? 'Comparison'}: ${formatValue(clamp(d.compare))}`);
                }
                const isActive = d.key === activeKey;
                return (
                  <button
                    key={d.key}
                    type="button"
                    data-bar={d.key}
                    data-chart-mark
                    aria-label={parts.join(', ')}
                    aria-describedby={isActive ? tooltipId : undefined}
                    onMouseEnter={() => setActiveKey(d.key)}
                    onMouseLeave={() => setActiveKey((current) => (current === d.key ? null : current))}
                    onFocus={() => setActiveKey(d.key)}
                    onBlur={() => setActiveKey((current) => (current === d.key ? null : current))}
                    onClick={() => setActiveKey(d.key)}
                    className={`flex min-w-0 flex-1 items-end justify-center gap-px rounded-sm bg-transparent p-0 ${
                      isActive ? 'bg-cp-canvas' : ''
                    }`}
                  >
                    {d.compare != null && (
                      <span
                        data-series="compare"
                        className="min-w-0 flex-1 rounded-t-sm"
                        style={{ ...barSize(d.compare), background: COMPARE_COLOR, maxWidth: 14 }}
                      />
                    )}
                    <span
                      data-series="value"
                      className="min-w-0 flex-1 rounded-t-sm"
                      style={{ ...barSize(d.value), background: d.partial ? stripes(color) : color, maxWidth: hasCompare ? 14 : 28 }}
                    />
                  </button>
                );
              })}
            </div>

            {active && (
              <div
                id={tooltipId}
                role="tooltip"
                className="pointer-events-none absolute top-0 z-20 w-max max-w-[220px] rounded-cp border border-cp-border bg-cp-card px-3 py-2 text-xs text-cp-text"
                style={
                  (activeIndex + 0.5) / data.length <= 0.5
                    ? { left: `${((activeIndex + 1) / data.length) * 100}%`, marginLeft: 4 }
                    : { right: `${((data.length - activeIndex) / data.length) * 100}%`, marginRight: 4 }
                }
              >
                <div className="font-medium">{active.title ?? active.label}{active.partial ? ' (incomplete)' : ''}</div>
                <div className="mt-0.5 text-cp-muted">
                  {seriesLabel ? `${seriesLabel}: ` : ''}
                  <span className="text-cp-text">{formatValue(clamp(active.value))}</span>
                </div>
                {active.compare != null && (
                  <div className="text-cp-muted">
                    {compareLabel ?? 'Comparison'}: {formatValue(clamp(active.compare))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div aria-hidden="true" data-axis="x" className={`mt-1.5 flex ${data.length > 16 ? 'gap-px' : 'gap-1'}`}>
            {data.map((d, index) => (
              <span key={d.key} className="relative h-3 min-w-0 flex-1 text-[11px] leading-none text-cp-muted">
                {index % step === 0 && (
                  <span className="absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap">{d.label}</span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
