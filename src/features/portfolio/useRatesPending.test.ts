import { describe, expect, it } from 'vitest';
import { needsRates } from '@/features/portfolio/useRatesPending';

const unconverted = (amount: number) => amount;
const converted = (amount: number, from: string, to: string) => (from === to ? amount : amount * 0.5);

describe('needsRates', () => {
  it('waits while an amount in another currency comes back unconverted', () => {
    expect(needsRates([{ currency: 'CAD' }, { currency: 'INR' }], 'CAD', unconverted)).toBe(true);
  });

  it('does not wait once rates convert every currency held', () => {
    expect(needsRates([{ currency: 'CAD' }, { currency: 'INR' }, { currency: 'USD' }], 'CAD', converted)).toBe(false);
  });

  it('does not wait when everything is already in the display currency, or nothing has loaded', () => {
    expect(needsRates([{ currency: 'CAD' }], 'CAD', unconverted)).toBe(false);
    expect(needsRates([], 'CAD', unconverted)).toBe(false);
    expect(needsRates(null, 'CAD', unconverted)).toBe(false);
  });
});
