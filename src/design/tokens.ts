export interface Palette {
  canvas: string;
  card: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  gain: string;
  loss: string;
}

export type ThemeName = 'light' | 'dark';

export const lightPalette: Palette = {
  canvas: '#f7f8fa',
  card: '#ffffff',
  border: '#e2e4e9',
  textPrimary: '#14161a',
  textSecondary: '#5c6270',
  accent: '#2563eb',
  gain: '#059669',
  loss: '#dc2626',
};

export const darkPalette: Palette = {
  canvas: '#0f1115',
  card: '#181b21',
  border: '#2a2e37',
  textPrimary: '#edeef0',
  textSecondary: '#9a9fa8',
  accent: '#2563eb',
  gain: '#10b981',
  loss: '#ef4444',
};

/**
 * Categorical data colours, in slot order (`--cp-data-1..8`). Charts, legends and
 * category / sector markers only; see design_system.md, "Data colours".
 * Keep in sync with src/styles/index.css.
 */
export const DATA_COLORS: Record<ThemeName, readonly string[]> = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
};

/** Neutral grey for the folded "Other" series and for unknown entities. */
export const DATA_COLOR_OTHER: Record<ThemeName, string> = {
  light: '#aab0bb',
  dark: '#6b7280',
};

/** OS light/dark preference. For the active app theme use `useTheme()` instead. */
export function getSystemTheme(): ThemeName {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

export function getPalette(theme: ThemeName): Palette {
  return theme === 'dark' ? darkPalette : lightPalette;
}

/** Tint a hex color for icon wells, washes, and soft borders. */
export function withAlpha(hex: string | null | undefined, alpha: number): string {
  const raw = String(hex || '').replace('#', '');
  if (raw.length !== 6) return hex ?? '';
  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
