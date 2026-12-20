import { describe, expect, it } from 'vitest';
import { formatAllocationLabel } from './allocationLabel';

describe('formatAllocationLabel', () => {
  it('uppercases currency codes on the currency panel', () => {
    expect(formatAllocationLabel('usd', 'currency')).toBe('USD');
    expect(formatAllocationLabel('Cad', 'currency')).toBe('CAD');
    expect(formatAllocationLabel('INR', 'currency')).toBe('INR');
  });

  it('uppercases registered account acronyms', () => {
    for (const t of ['fhsa', 'tfsa', 'rrsp', 'resp', 'lira', 'rrif', 'rdsp', 'ira', 'ppf']) {
      expect(formatAllocationLabel(t, 'type')).toBe(t.toUpperCase());
    }
    expect(formatAllocationLabel('Fhsa', 'type')).toBe('FHSA');
  });

  it('handles multi-word and snake_case types', () => {
    expect(formatAllocationLabel('spousal_rrsp', 'type')).toBe('Spousal RRSP');
    expect(formatAllocationLabel('non_registered', 'type')).toBe('Non Registered');
    expect(formatAllocationLabel('401k', 'type')).toBe('401(k)');
  });

  it('title-cases ordinary words and brokers', () => {
    expect(formatAllocationLabel('cash', 'type')).toBe('Cash');
    expect(formatAllocationLabel('wealthsimple', 'broker')).toBe('Wealthsimple');
    expect(formatAllocationLabel('kite', 'broker')).toBe('Kite');
    expect(formatAllocationLabel('ibkr', 'broker')).toBe('IBKR');
  });

  it('does not treat three-letter types as currencies', () => {
    expect(formatAllocationLabel('tax', 'type')).toBe('Tax');
  });

  it('handles empty values', () => {
    expect(formatAllocationLabel(null)).toBe('');
    expect(formatAllocationLabel('  ')).toBe('');
  });
});
