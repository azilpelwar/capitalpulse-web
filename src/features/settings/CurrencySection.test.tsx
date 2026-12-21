import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CurrencyProvider } from '@/contexts/CurrencyContext';
import { CurrencySection } from '@/features/settings/CurrencySection';
import { DEFAULT_CURRENCY_STORAGE_KEY } from '@/utils/currency';

function renderSection() {
  return render(
    <CurrencyProvider>
      <CurrencySection />
    </CurrencyProvider>,
  );
}

afterEach(() => {
  window.localStorage.clear();
});

describe('CurrencySection', () => {
  it('starts on CAD when no default was picked', () => {
    renderSection();
    expect(screen.getByRole('radio', { name: /CAD/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('ignores a stale value under the old displayCurrency key', () => {
    window.localStorage.setItem('displayCurrency', 'INR');
    renderSection();
    expect(screen.getByRole('radio', { name: /CAD/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('saves the picked default on this device', () => {
    renderSection();
    fireEvent.click(screen.getByRole('radio', { name: /USD/ }));
    expect(window.localStorage.getItem(DEFAULT_CURRENCY_STORAGE_KEY)).toBe('USD');
    expect(screen.getByRole('radio', { name: /USD/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('reads a saved default', () => {
    window.localStorage.setItem(DEFAULT_CURRENCY_STORAGE_KEY, 'INR');
    renderSection();
    expect(screen.getByRole('radio', { name: /INR/ })).toHaveAttribute('aria-checked', 'true');
  });
});
