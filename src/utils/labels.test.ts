import { describe, expect, it } from 'vitest';
import {
  fixAcronymCasing,
  formatAllocationLabel,
  formatCurrencyCode,
} from './labels';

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
    expect(formatAllocationLabel('cas', 'broker')).toBe('CAS');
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

describe('formatCurrencyCode', () => {
  it('uppercases codes', () => {
    expect(formatCurrencyCode(' cad ')).toBe('CAD');
    expect(formatCurrencyCode(undefined)).toBe('');
  });
});

describe('fixAcronymCasing', () => {
  it('fixes acronyms and keeps other words as written', () => {
    expect(fixAcronymCasing('Fhsa')).toBe('FHSA');
    expect(fixAcronymCasing('tfsa contributions')).toBe('TFSA contributions');
    expect(fixAcronymCasing('Apple Inc')).toBe('Apple Inc');
    expect(fixAcronymCasing('AAPL')).toBe('AAPL');
    expect(fixAcronymCasing('send to us')).toBe('send to us');
  });
});
