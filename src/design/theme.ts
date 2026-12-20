import type { ThemeName } from '@/design/tokens';

/**
 * Theme plumbing shared by ThemeProvider and the pre-paint script in index.html.
 * Keep THEME_STORAGE_KEY and the attribute name in sync with that script.
 */
export const THEME_STORAGE_KEY = 'cp-theme';
export const THEME_ATTRIBUTE = 'data-theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';

export function isThemeName(value: unknown): value is ThemeName {
  return value === 'light' || value === 'dark';
}

function darkQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(DARK_QUERY);
}

/** OS preference; light when matchMedia is unavailable (SSR, jsdom). */
export function getSystemThemePreference(): ThemeName {
  return darkQuery()?.matches ? 'dark' : 'light';
}

/** Subscribe to OS light/dark changes. Returns an unsubscribe function. */
export function subscribeToSystemTheme(onChange: (theme: ThemeName) => void): () => void {
  const mq = darkQuery();
  if (!mq) return () => {};
  const handler = (event: MediaQueryListEvent) => onChange(event.matches ? 'dark' : 'light');
  mq.addEventListener('change', handler);
  return () => mq.removeEventListener('change', handler);
}

/** Explicit user choice, or null when the user has not picked one (or storage is blocked). */
export function readStoredTheme(): ThemeName | null {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeName(value) ? value : null;
  } catch {
    return null;
  }
}

/** Forget the explicit choice so the app follows the OS again. */
export function clearStoredTheme(): void {
  try {
    window.localStorage.removeItem(THEME_STORAGE_KEY);
  } catch {
    // Blocked storage: nothing was persisted.
  }
}

export function writeStoredTheme(theme: ThemeName): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private mode / blocked storage: the choice lasts for this page view only.
  }
}

/** Theme currently applied to <html>, falling back to the OS preference. */
export function getAppliedTheme(): ThemeName {
  if (typeof document !== 'undefined') {
    const value = document.documentElement.getAttribute(THEME_ATTRIBUTE);
    if (isThemeName(value)) return value;
  }
  return getSystemThemePreference();
}

/** Stored choice wins; otherwise follow the OS. */
export function resolveInitialTheme(): ThemeName {
  return readStoredTheme() ?? getSystemThemePreference();
}

/**
 * Write the theme to <html data-theme> so every `--cp-*` / `--clerk-*` variable
 * in src/styles/index.css flips. Fires `cp-themechange` for non-React listeners
 * (lightweight-charts instances).
 */
export function applyThemeToDocument(theme: ThemeName): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (root.getAttribute(THEME_ATTRIBUTE) === theme) return;
  root.setAttribute(THEME_ATTRIBUTE, theme);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ThemeName>('cp-themechange', { detail: theme }));
  }
}
