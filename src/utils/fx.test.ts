import { describe, expect, it } from 'vitest';
import { canConvertCurrency, convertCurrency } from '@/utils/fx';

describe('canConvertCurrency', () => {
  const rates = { USD: 1, CAD: 1.4, INR: 84 };

  it('is true for the same currency, to and from USD, and between two quoted currencies', () => {
    expect(canConvertCurrency('AED', 'AED', {})).toBe(true);
    expect(canConvertCurrency('USD', 'CAD', rates)).toBe(true);
    expect(canConvertCurrency('INR', 'USD', rates)).toBe(true);
    expect(canConvertCurrency('INR', 'CAD', rates)).toBe(true);
  });

  it('is false when either side has no rate, exactly where convertCurrency hands the amount back', () => {
    expect(canConvertCurrency('AED', 'CAD', rates)).toBe(false);
    expect(canConvertCurrency('CAD', 'AED', rates)).toBe(false);
    expect(canConvertCurrency('INR', 'CAD', {})).toBe(false);
    expect(canConvertCurrency('INR', 'CAD', null)).toBe(false);
    expect(convertCurrency(5000000, 'AED', 'CAD', rates)).toBe(5000000);
  });
});
