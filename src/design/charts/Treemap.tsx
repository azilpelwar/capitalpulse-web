import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Logo } from '@/design/Logo';
import { dataColorVar, type DataSlot } from '@/design/dataColors';
import { squarify } from '@/design/charts/treemapLayout';
import { useElementWidth } from '@/hooks/useElementWidth';

export type TreemapTone =
  /** Gain / loss intensity from a percentage change (day change, total return). */
  | { kind: 'change'; percent: number }
  /** Categorical data colour of the tile's entity. */
  | { kind: 'data'; slot: DataSlot }
  | { kind: 'neutral' };

export interface TreemapItem {
  id: string;
  /** Sets the tile's area. It is never printed, so it needs no masking. */
  value: number;
  label: string;
  /**
   * Second line, already formatted. Money must come from the shared masking
   * formatters (formatCurrency, formatChartMoney) so "hide amounts" works.
   */
  sublabel?: string;
  /** Shorter second line for a tile too narrow for `sublabel` (the tooltip always shows the full one). */
  sublabelShort?: string;
  tone?: TreemapTone;
  logoUrl?: string | null;
  /** Extra tooltip content, already formatted (and masked where it is money). */
  tooltip?: ReactNode;
}

interface TreemapProps {
  items: readonly TreemapItem[];
  /** Names the chart for screen readers ("Holdings by value"). */
  ariaLabel: string;
  height?: number;
  /** Width override; by default the chart fills and follows its container. */
  width?: number;
  /** |percent| where the gain / loss tint steps up: [light→medium, medium→strong]. */
  changeSteps?: readonly [number, number];
  onSelect?: (item: TreemapItem) => void;
  className?: string;
}

const GAP = 2;
/** Below these sizes a tile hides parts of its content instead of clipping them. */
const LABEL_MIN = { height: 24 };
const SUBLABEL_MIN = { width: 56, height: 44 };
const LOGO_MIN = { width: 72, height: 72 };
/** From this width a label that does not fit is cut with an ellipsis; narrower tiles leave it to the tooltip. */
const LABEL_CLIP_MIN_WIDTH = 96;
/** Horizontal padding and border of a tile, which its text cannot use. */
const TILE_INSET = 14;
const COMPACT_TILE_WIDTH = 56;
/** A tile this tall can print a label on two lines. */
const WRAPPED_LABEL_MIN_HEIGHT = 38;

let measureContext: CanvasRenderingContext2D | null | undefined;
const measured = new Map<string, number>();

/**
 * Width of a tile's text in pixels, so a small tile prints a label only when
 * the whole of it fits. Measured with the page's own font; where there is no
 * canvas (tests) it is estimated from the length.
 */
function textWidth(text: string, fontSize: number, weight: number): number {
  const key = `${weight}|${fontSize}|${text}`;
  const known = measured.get(key);
  if (known !== undefined) return known;
  if (measureContext === undefined) {
    try {
      measureContext = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
    } catch {
      measureContext = null;
    }
  }
  let width = text.length * fontSize * 0.7;
  if (measureContext) {
    measureContext.font = `${weight} ${fontSize}px ${getComputedStyle(document.body).fontFamily || 'sans-serif'}`;
    width = Math.ceil(measureContext.measureText(text).width) + 1;
  }
  if (measured.size > 2000) measured.clear();
  measured.set(key, width);
  return width;
}

const TOOLTIP_WIDTH = 220;

function tileColors(tone: TreemapTone | undefined, steps: readonly [number, number]) {
  if (tone?.kind === 'data') {
    const color = dataColorVar(tone.slot);
    return {
      background: `color-mix(in srgb, ${color} 28%, var(--cp-card))`,
      borderColor: `color-mix(in srgb, ${color} 60%, var(--cp-card))`,
    };
  }
  if (tone?.kind === 'change' && Number.isFinite(tone.percent) && tone.percent !== 0) {
    const color = tone.percent > 0 ? 'var(--cp-gain)' : 'var(--cp-loss)';
    const size = Math.abs(tone.percent);
    const strength = size < steps[0] ? 18 : size < steps[1] ? 34 : 54;
    return {
      background: `color-mix(in srgb, ${color} ${strength}%, var(--cp-card))`,
      borderColor: `color-mix(in srgb, ${color} ${strength + 14}%, var(--cp-card))`,
    };
  }
  return { background: 'var(--cp-canvas)', borderColor: 'var(--cp-border)' };
}

/**
 * Treemap: one tile per item, area by value, colour by tone. Tiles are buttons
 * (keyboard focus, tap), and hover / focus / tap opens a tooltip, which is also
 * where the label lives when a tile is too small to print it.
 */
export function Treemap({
  items,
  ariaLabel,
  height = 320,
  width: fixedWidth,
  changeSteps = [1, 3],
  onSelect,
  className = '',
}: TreemapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const measured = useElementWidth(containerRef);
  const width = fixedWidth ?? measured;
  const [activeId, setActiveId] = useState<string | null>(null);
  const tooltipId = useId();

  const rects = useMemo(
    () => squarify(items, width, height, (item) => item.value),
    [items, width, height],
  );
  const active = rects.find((rect) => rect.item.id === activeId) ?? null;

  // Touch: a tap outside the chart closes the tooltip (iOS does not blur buttons on its own).
  useEffect(() => {
    if (activeId === null) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setActiveId(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [activeId]);

  let tooltipStyle: { left: number; top?: number; bottom?: number; width: number } | null = null;
  if (active) {
    const tipWidth = Math.min(TOOLTIP_WIDTH, Math.max(120, width - 8));
    const centre = active.x + active.width / 2;
    const left = Math.min(Math.max(4, centre - tipWidth / 2), Math.max(4, width - tipWidth - 4));
    // Below the tile when it sits in the top half, above it otherwise, so it never covers its own tile label.
    tooltipStyle =
      active.y + active.height / 2 < height / 2
        ? { left, top: Math.min(active.y + active.height + 4, height - 8), width: tipWidth }
        : { left, bottom: Math.min(height - active.y + 4, height - 8), width: tipWidth };
  }

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label={ariaLabel}
      className={`relative w-full ${className}`}
      style={{ height }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setActiveId(null);
      }}
    >
      {rects.map((rect) => {
        const { item } = rect;
        const tileWidth = Math.max(0, rect.width - GAP);
        const tileHeight = Math.max(0, rect.height - GAP);
        // A small tile prints its label only whole; a clipped stub reads worse than the tooltip.
        // A narrow tile gives up some padding so a short symbol still fits on one line.
        const compact = tileWidth < COMPACT_TILE_WIDTH;
        const room = tileWidth - (compact ? TILE_INSET - 4 : TILE_INSET);
        const labelFits = textWidth(item.label, 12, 500) <= room;
        // In a small tile a long symbol is set smaller, then on two lines, rather than leave the tile blank.
        const narrow = !labelFits;
        const smallLabel = narrow && textWidth(item.label, 10, 500) <= room;
        // Two lines of about the same length ("GOLD" / "BAR"), not one letter left over.
        const half = Math.ceil(item.label.length / 2);
        const wrapLabel =
          narrow &&
          !smallLabel &&
          tileHeight >= WRAPPED_LABEL_MIN_HEIGHT &&
          textWidth(item.label.slice(0, half), 10, 500) <= room &&
          textWidth(item.label.slice(half), 10, 500) <= room;
        // Whole, smaller or on two lines; cut with an ellipsis only in a tile wide enough to say something.
        const showLabel =
          tileHeight >= LABEL_MIN.height &&
          (labelFits || smallLabel || wrapLabel || tileWidth >= LABEL_CLIP_MIN_WIDTH);
        // Second line: the full text, or its short form when only that fits. Never without the label.
        const canSublabel = showLabel && tileHeight >= SUBLABEL_MIN.height + (wrapLabel ? 14 : 0);
        const sublabel =
          canSublabel && item.sublabel
            ? textWidth(item.sublabel, 11, 400) <= room
              ? item.sublabel
              : item.sublabelShort && textWidth(item.sublabelShort, 11, 400) <= room
                ? item.sublabelShort
                : tileWidth >= SUBLABEL_MIN.width && !item.sublabelShort
                  ? item.sublabel
                  : null
            : null;
        const showSublabel = sublabel != null;
        const showLogo =
          item.logoUrl !== undefined && tileWidth >= LOGO_MIN.width && tileHeight >= LOGO_MIN.height;
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            data-tile={item.id}
            data-chart-mark
            aria-label={item.sublabel ? `${item.label}, ${item.sublabel}` : item.label}
            aria-describedby={isActive ? tooltipId : undefined}
            onMouseEnter={() => setActiveId(item.id)}
            onMouseLeave={() => setActiveId((current) => (current === item.id ? null : current))}
            onFocus={() => setActiveId(item.id)}
            onBlur={() => setActiveId((current) => (current === item.id ? null : current))}
            onClick={() => {
              setActiveId(item.id);
              onSelect?.(item);
            }}
            className={`absolute flex flex-col items-start justify-start gap-0.5 overflow-hidden rounded-md border text-left text-cp-text focus-visible:z-10 ${
              compact ? 'px-1 py-1.5' : 'p-1.5'
            } ${isActive ? 'z-10' : ''}`}
            style={{
              left: rect.x,
              top: rect.y,
              width: tileWidth,
              height: tileHeight,
              ...tileColors(item.tone, changeSteps),
            }}
          >
            {showLogo && <Logo src={item.logoUrl} name={item.label} size="sm" className="mb-0.5" />}
            {showLabel && (
              <span
                className={
                  wrapLabel
                    ? 'block max-w-full overflow-hidden whitespace-nowrap text-[10px] font-medium leading-[13px]'
                    : smallLabel
                      ? 'block max-w-full whitespace-nowrap text-[10px] font-medium leading-4'
                      : 'block max-w-full truncate text-xs font-medium leading-4'
                }
              >
                {wrapLabel ? (
                  <>
                    {item.label.slice(0, half)}
                    <br />
                    {item.label.slice(half)}
                  </>
                ) : (
                  item.label
                )}
              </span>
            )}
            {showSublabel && (
              <span className="block max-w-full truncate text-[11px] leading-4 text-cp-text opacity-75">
                {sublabel}
              </span>
            )}
          </button>
        );
      })}

      {active && tooltipStyle && (
        <div
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none absolute z-20 rounded-cp border border-cp-border bg-cp-card px-3 py-2 text-xs text-cp-text"
          style={tooltipStyle}
        >
          <div className="truncate font-medium">{active.item.label}</div>
          {active.item.sublabel && <div className="mt-0.5 text-cp-muted">{active.item.sublabel}</div>}
          {active.item.tooltip && <div className="mt-1 text-cp-muted">{active.item.tooltip}</div>}
        </div>
      )}
    </div>
  );
}
