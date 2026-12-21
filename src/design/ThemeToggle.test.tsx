import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ThemeToggle } from '@/design/ThemeToggle';
import { THEME_STORAGE_KEY } from '@/design/theme';

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

describe('ThemeToggle', () => {
  it('cycles System → Light → Dark → System', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    const button = screen.getByRole('button', { name: /Theme: System \(follows your device\)\. Switch to Light/ });
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();

    act(() => button.click());
    expect(button).toHaveAccessibleName('Theme: Light. Switch to Dark.');
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');

    act(() => button.click());
    expect(button).toHaveAccessibleName('Theme: Dark. Switch to System.');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    act(() => button.click());
    expect(button).toHaveAccessibleName(/Theme: System/);
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('starts from a saved choice and shows its name when labelled', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    render(
      <ThemeProvider>
        <ThemeToggle showLabel />
      </ThemeProvider>,
    );
    const button = screen.getByRole('button', { name: 'Theme: Dark. Switch to System.' });
    expect(button).toHaveTextContent('Dark');
  });

  it('two toggles share one source of truth', () => {
    render(
      <ThemeProvider>
        <ThemeToggle showLabel />
        <ThemeToggle />
      </ThemeProvider>,
    );
    const [first, second] = screen.getAllByRole('button');
    act(() => first!.click());
    expect(second).toHaveAccessibleName('Theme: Light. Switch to Dark.');
  });
});
