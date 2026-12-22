import { DATA_COLORS, DATA_COLOR_OTHER, darkPalette, lightPalette, withAlpha } from '@/design/tokens';
import type { DataSlot } from '@/design/dataColors';
import { getAppliedTheme } from '@/design/theme';
import { maskAmount } from '@/design/amountVisibility';

/** Muted sequential palette for allocation slices — accent first, then neutrals. No rainbow. */
export const ALLOCATION_COLORS = [
  lightPalette.accent,
  '#3b82f6',
  '#64748b',
  '#94a3b8',
  '#cbd5e1',
  '#1d4ed8',
  '#475569',
  '#9a9fa8',
];

export const FAMILY_ALLOCATION_COLORS = {
  currency: [lightPalette.accent, lightPalette.gain, '#9a9fa8'],
  sector: [lightPalette.accent, lightPalette.gain, '#5c6270', '#9a9fa8', '#2a2e37'],
  risk: [lightPalette.gain, '#9a9fa8', lightPalette.loss],
};

export function readCssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/** Live theme from CSS variables (falls back to the palette of the theme on <html>). */
export function getChartColors() {
  const theme = getAppliedTheme();
  const fallback = theme === 'dark' ? darkPalette : lightPalette;

  return {
    canvas: readCssVar('--cp-canvas', fallback.canvas),
    card: readCssVar('--cp-card', fallback.card),
    border: readCssVar('--cp-border', fallback.border),
    text: readCssVar('--cp-text', fallback.textPrimary),
    muted: readCssVar('--cp-text-muted', fallback.textSecondary),
    accent: readCssVar('--cp-accent', fallback.accent),
    gain: readCssVar('--cp-gain', fallback.gain),
    loss: readCssVar('--cp-loss', fallback.loss),
  };
}

/**
 * Resolved data colours for canvas charts (lightweight-charts cannot read CSS variables).
 * SVG / HTML charts should use `dataColorVar(slot)` instead so they follow the theme for free.
 */
export function getDataColors(): { series: string[]; other: string } {
  const theme = getAppliedTheme();
  return {
    series: DATA_COLORS[theme].map((fallback, index) => readCssVar(`--cp-data-${index + 1}`, fallback)),
    other: readCssVar('--cp-data-other', DATA_COLOR_OTHER[theme]),
  };
}

/** Resolved colour of one slot, for canvas charts. */
export function getDataColor(slot: DataSlot): string {
  const colors = getDataColors();
  return slot === 'other' ? colors.other : (colors.series[slot - 1] ?? colors.other);
}

export function getTimeSeriesTheme({ positive = true }: { positive?: boolean } = {}) {
  const c = getChartColors();
  const line = positive ? c.gain : c.loss;
  return {
    background: c.card,
    text: c.muted,
    border: c.border,
    grid: withAlpha(c.border, 0.65),
    line,
    areaTop: withAlpha(line, 0.22),
    areaBottom: withAlpha(line, 0.02),
    crosshair: c.border,
  };
}

export function formatChartMoney(value: number | null | undefined, currency = 'USD'): string {
  if (value == null || Number.isNaN(value)) return '—';
  return maskAmount(formatChartMoneyRaw(value, currency));
}

function formatChartMoneyRaw(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: value >= 1000 ? 0 : 2,
    }).format(value);
  } catch {
    return `$${Number(value).toLocaleString()}`;
  }
}
