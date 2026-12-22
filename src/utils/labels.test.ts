import { describe, expect, it } from 'vitest';
import {
  fixAcronymCasing,
  formatAllocationLabel,
  formatCurrencyCode,
  describeAccountType,
  humanizeLabel,
  OTHER_ACCOUNTS_KEY,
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

describe('humanizeLabel', () => {
  it('turns snake, kebab and camel case keys into words', () => {
    expect(humanizeLabel('mutual_fund')).toBe('Mutual Fund');
    expect(humanizeLabel('non-registered')).toBe('Non Registered');
    expect(humanizeLabel('fixedIncome')).toBe('Fixed Income');
    expect(humanizeLabel('stock')).toBe('Stock');
    expect(humanizeLabel('MUTUAL_FUND')).toBe('Mutual Fund');
  });

  it('fixes a lower-case first letter and keeps the rest as written', () => {
    expect(humanizeLabel('mutual Funds')).toBe('Mutual Funds');
    expect(humanizeLabel('iShares core')).toBe('iShares Core');
    expect(humanizeLabel('Maple Brokerage')).toBe('Maple Brokerage');
    expect(humanizeLabel('ETF / Fund')).toBe('ETF / Fund');
  });

  it('uppercases acronyms by rule, with no list of the values seen', () => {
    // No vowel, 2 to 5 letters: a code, whatever it is.
    for (const code of ['cdsl', 'nsdl', 'tsx', 'xqzt', 'bnpl']) expect(humanizeLabel(code)).toBe(code.toUpperCase());
    // The documented generic sets.
    for (const code of ['etf', 'tfsa', 'rrsp', 'fhsa', 'usd', 'nse']) expect(humanizeLabel(code)).toBe(code.toUpperCase());
    expect(humanizeLabel('etfs')).toBe('ETFs');
    expect(humanizeLabel('cdsl_demat')).toBe('CDSL Demat');
    expect(humanizeLabel('Cdsl')).toBe('CDSL');
  });

  it('keeps tokens the source wrote in capitals', () => {
    expect(humanizeLabel('ABCD holdings')).toBe('ABCD Holdings');
    expect(humanizeLabel('NORTHGATE BANK')).toBe('NORTHGATE BANK');
  });

  it('does not shout ordinary short words or abbreviations', () => {
    expect(humanizeLabel('tax')).toBe('Tax');
    expect(humanizeLabel('cash')).toBe('Cash');
    expect(humanizeLabel('maple pvt ltd')).toBe('Maple Pvt Ltd');
    expect(humanizeLabel('added_by_hand')).toBe('Added by Hand');
    expect(humanizeLabel('simple savings')).toBe('Simple Savings');
  });

  it('handles empty values', () => {
    expect(humanizeLabel(null)).toBe('');
    expect(humanizeLabel('  ')).toBe('');
  });
});

describe('describeAccountType', () => {
  it('labels a missing type as Other accounts, with a note', () => {
    for (const value of [null, undefined, '', 'unknown', 'Other', 'null']) {
      const described = describeAccountType(value);
      expect(described.key).toBe(OTHER_ACCOUNTS_KEY);
      expect(described.label).toBe('Other accounts');
      expect(described.note).toMatch(/not on record/);
    }
  });

  it('labels manual as added by hand and humanizes the rest', () => {
    expect(describeAccountType('manual').label).toBe('Added by hand');
    expect(describeAccountType('tfsa')).toEqual({ key: 'tfsa', label: 'TFSA' });
    expect(describeAccountType('spousal_rrsp').label).toBe('Spousal RRSP');
    expect(describeAccountType('Non Registered').key).toBe('non_registered');
  });
});
