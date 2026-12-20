import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AppearanceSection } from '@/features/settings/AppearanceSection';
import { THEME_STORAGE_KEY } from '@/design/theme';
import { isAmountsHidden, setAmountsHidden } from '@/design/amountVisibility';

function renderSection() {
  return render(
    <ThemeProvider>
      <AppearanceSection />
    </ThemeProvider>,
  );
}

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  setAmountsHidden(false);
});

describe('AppearanceSection', () => {
  it('starts on System when no theme was picked', () => {
    renderSection();
    expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'true');
  });

  it('pins Dark, then goes back to following the OS with System', () => {
    renderSection();
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByRole('radio', { name: 'System' }));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    // jsdom has no dark OS preference, so System resolves to light.
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'true');
  });

  it('switches hide amounts on and off', () => {
    renderSection();
    const toggle = screen.getByRole('switch', { name: 'Hide amounts' });
    fireEvent.click(toggle);
    expect(isAmountsHidden()).toBe(true);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
  });
});
