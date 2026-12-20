import { createContext, useContext, type SetStateAction } from 'react';
import { getPalette, type Palette, type ThemeName } from '@/design/tokens';
import { getAppliedTheme } from '@/design/theme';

/** What the user picked: a fixed theme, or follow the OS. */
export type ThemePreference = ThemeName | 'system';

export interface ThemeContextValue {
  theme: ThemeName;
  /** True once the user has picked a theme (persisted); false while following the OS. */
  isExplicit: boolean;
  /** `system` while following the OS, else the pinned theme. */
  preference: ThemePreference;
  setPreference: (next: ThemePreference) => void;
  setTheme: (next: SetStateAction<ThemeName>) => void;
  toggleTheme: () => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Shared light/dark theme. Outside a ThemeProvider (isolated tests, DEV previews)
 * it reads the theme already on <html> and setters are no-ops.
 */
export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (context) return context;
  return {
    theme: getAppliedTheme(),
    isExplicit: false,
    preference: 'system',
    setPreference: () => {},
    setTheme: () => {},
    toggleTheme: () => {},
  };
}

/** Palette object for components that still style with inline colours. */
export function usePalette(): Palette {
  return getPalette(useTheme().theme);
}
