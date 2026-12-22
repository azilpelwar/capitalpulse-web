/**
 * A small line of a value over time: no axis, no grid, no interaction. Pure
 * SVG, so it is cheap enough to draw once per table row.
 *
 * The line is green when the last value is above the first, red when below
 * and muted when level; the same thing is said in words in its accessible
 * name ("up 4.2% in 30 days"), so colour is never the only signal.
 */

import { sparklineChange, sparklineLabel, sparklinePoints, type SparklineChange } from '@/design/charts/sparklineMath';

const usable = (values: readonly number[]) => values.filter((value) => Number.isFinite(value));

const STROKE: Record<SparklineChange['direction'], string> = {
  up: 'var(--cp-gain)',
  down: 'var(--cp-loss)',
  flat: 'var(--cp-text-muted)',
};

interface SparklineProps {
  /** Oldest first. Values that are not finite numbers are skipped. */
  values: readonly number[];
  /** The window in words, for the accessible name: "30 days". */
  period: string;
  width?: number;
  height?: number;
  /** Replaces the generated accessible name. */
  ariaLabel?: string;
  className?: string;
}

/** Draws nothing when there are fewer than two values: the caller shows its own fallback. */
export function Sparkline({ values, period, width = 80, height = 24, ariaLabel, className = '' }: SparklineProps) {
  const list = usable(values);
  if (list.length < 2) return null;
  const { direction } = sparklineChange(list);
  const label = ariaLabel ?? sparklineLabel(list, period);
  return (
    <svg
      role="img"
      aria-label={label}
      data-sparkline={direction}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      preserveAspectRatio="none"
      className={`block max-w-full shrink-0 overflow-visible ${className}`}
    >
      <title>{label}</title>
      <polyline
        points={sparklinePoints(list, width, height)}
        fill="none"
        stroke={STROKE[direction]}
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
