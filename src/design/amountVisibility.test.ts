// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AMOUNTS_ATTRIBUTE,
  AMOUNTS_EVENT,
  AMOUNTS_STORAGE_KEY,
  isAmountsHidden,
  maskAmount,
  setAmountsHidden,
  subscribeToAmountsHidden,
  toggleAmountsHidden,
} from '@/design/amountVisibility';
import { formatCurrency, formatPercent } from '@/utils/formatters';
import { formatMoney } from '@/features/spending/format';
import { formatChartMoney } from '@/design/charts/chartTheme';
import { formatDistinctAxisTicks, formatExactAxisValue } from '@/design/charts/axisTicks';
import { formatChartValue } from '@/features/chat/charts/chartFormat';

afterEach(() => {
  setAmountsHidden(false);
});

describe('hide amounts store', () => {
  it('persists the choice, mirrors it to <html> and notifies listeners', () => {
    const listener = vi.fn();
    const onEvent = vi.fn();
    const unsubscribe = subscribeToAmountsHidden(listener);
    window.addEventListener(AMOUNTS_EVENT, onEvent);

    toggleAmountsHidden();
    expect(isAmountsHidden()).toBe(true);
    expect(window.localStorage.getItem(AMOUNTS_STORAGE_KEY)).toBe('1');
    expect(document.documentElement).toHaveAttribute(AMOUNTS_ATTRIBUTE, 'true');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(onEvent).toHaveBeenCalledTimes(1);

    toggleAmountsHidden();
    expect(window.localStorage.getItem(AMOUNTS_STORAGE_KEY)).toBeNull();
    expect(document.documentElement).not.toHaveAttribute(AMOUNTS_ATTRIBUTE);

    unsubscribe();
    window.removeEventListener(AMOUNTS_EVENT, onEvent);
  });
});

describe('maskAmount', () => {
  it('passes values through while amounts are visible', () => {
    expect(maskAmount('$1,234.50')).toBe('$1,234.50');
  });

  it('keeps sign, symbol and code but hides the digits', () => {
    setAmountsHidden(true);
    expect(maskAmount('$73,026.64')).toBe('$••••');
    expect(maskAmount('-C$1,234.50')).toBe('-C$••••');
    expect(maskAmount('+₹12,34,567.00')).toBe('+₹••••');
    expect(maskAmount('12.50 USD')).toBe('•••• USD');
    expect(maskAmount('$1.2M')).toBe('$••••');
  });
});

describe('money formatters with amounts hidden', () => {
  it('mask money but leave percentages alone', () => {
    setAmountsHidden(true);
    expect(formatCurrency(73026.64, 'USD')).toBe('$••••');
    expect(formatCurrency(73026.64, 'USD', { reveal: true })).toBe('$73,026.64');
    expect(formatMoney(52.4, 'CAD')).not.toMatch(/\d/);
    expect(formatChartMoney(1500, 'USD')).not.toMatch(/\d/);
    expect(formatExactAxisValue(1500, 'USD', 'currency')).not.toMatch(/\d/);
    expect(formatChartValue(1500, { currency: 'USD', valueFormat: 'currency' })).not.toMatch(/\d/);
    expect(formatPercent(12.5)).toBe('12.50%');
    expect(formatExactAxisValue(12.5, 'USD', 'percent')).toBe('12.50%');
  });

  it('blank money axis ticks and keep percent ticks', () => {
    setAmountsHidden(true);
    expect(formatDistinctAxisTicks([1000, 2000], 'USD', 'currency', false)).toEqual(['', '']);
    expect(formatDistinctAxisTicks([10, 20], 'USD', 'percent', false)).not.toContain('');
  });
});
