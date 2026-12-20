import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type SetStateAction } from 'react';
import type { ThemeName } from '@/design/tokens';
import {
  applyThemeToDocument,
  clearStoredTheme,
  getSystemThemePreference,
  readStoredTheme,
  resolveInitialTheme,
  subscribeToSystemTheme,
  writeStoredTheme,
} from '@/design/theme';
import { ThemeContext, type ThemeContextValue, type ThemePreference } from '@/contexts/useTheme';

interface ThemeProviderProps {
  children: ReactNode;
}

/**
 * One theme source for landing, auth and the app shell.
 * Default = OS preference (live). A toggle stores an explicit choice in localStorage.
 * index.html sets <html data-theme> before first paint; this keeps it in sync.
 */
export function ThemeProvider({ children }: ThemeProviderProps) {
  const [theme, setThemeState] = useState<ThemeName>(() => {
    const initial = resolveInitialTheme();
    applyThemeToDocument(initial);
    return initial;
  });
  const [isExplicit, setIsExplicit] = useState<boolean>(() => readStoredTheme() !== null);
  const themeRef = useRef(theme);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    if (isExplicit) return undefined;
    return subscribeToSystemTheme((next) => {
      themeRef.current = next;
      applyThemeToDocument(next);
      setThemeState(next);
    });
  }, [isExplicit]);

  const setTheme = useCallback((next: SetStateAction<ThemeName>) => {
    const resolved = typeof next === 'function' ? next(themeRef.current) : next;
    themeRef.current = resolved;
    // Apply before React re-renders so children reading CSS vars see the new values.
    applyThemeToDocument(resolved);
    writeStoredTheme(resolved);
    setThemeState(resolved);
    setIsExplicit(true);
  }, []);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      if (next !== 'system') {
        setTheme(next);
        return;
      }
      // Back to the OS: drop the stored choice and adopt the current OS theme;
      // the effect above then tracks further OS changes live.
      clearStoredTheme();
      const system = getSystemThemePreference();
      themeRef.current = system;
      applyThemeToDocument(system);
      setThemeState(system);
      setIsExplicit(false);
    },
    [setTheme],
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, [setTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isExplicit,
      preference: isExplicit ? theme : 'system',
      setPreference,
      setTheme,
      toggleTheme,
    }),
    [theme, isExplicit, setPreference, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
