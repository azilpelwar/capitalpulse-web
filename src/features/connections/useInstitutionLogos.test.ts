import { describe, expect, it } from 'vitest';
import type { CatalogEntry } from '@/features/connections/catalog';
import { institutionLogoLookup, institutionTokens } from '@/features/connections/useInstitutionLogos';

const entry = (id: string, name: string, aliases: string[] = [], logo = true): CatalogEntry =>
  ({
    id,
    name,
    aliases,
    logoUrl: logo ? `https://logos.example.test/${id}.png` : undefined,
  }) as CatalogEntry;

const url = (id: string) => `https://logos.example.test/${id}.png`;

const lookup = institutionLogoLookup([
  entry('northwind', 'Northwind Bank', ['northwind', 'nwb visa']),
  entry('northwind-direct', 'Northwind Direct Investing', ['northwind direct']),
  entry('tailspin', 'Tailspin Financial', ['tsf', 'tailspin trust']),
  entry('contoso', 'Banque Contoso', ['contoso', 'cb']),
  entry('fabrikam', 'Fabrikam Credit Union'),
  entry('adatum', 'Adatum Credit Union'),
  entry('nologo', 'Wingtip Bank', ['wingtip'], false),
]);

describe('institutionTokens', () => {
  it('drops case, punctuation, accents and a trailing masked number', () => {
    expect(institutionTokens('  Northwind   Bank ••1234')).toEqual(['northwind', 'bank']);
    expect(institutionTokens('Northwind Bank (...1234)')).toEqual(['northwind', 'bank']);
    expect(institutionTokens('Northwind Bank ending in 1234')).toEqual(['northwind', 'bank']);
    expect(institutionTokens('Northwind Bank x1234')).toEqual(['northwind', 'bank']);
    expect(institutionTokens('Banque Côntoso & Fils')).toEqual(['banque', 'contoso', 'and', 'fils']);
    expect(institutionTokens('Bank 24')).toEqual(['bank', '24']);
    expect(institutionTokens(null)).toEqual([]);
  });
});

describe('institutionLogoLookup', () => {
  it('still matches the name, id or an alias whatever the case or spacing', () => {
    expect(lookup('Northwind Bank')).toBe(url('northwind'));
    expect(lookup('  northwind   BANK ')).toBe(url('northwind'));
    expect(lookup('TSF')).toBe(url('tailspin'));
    expect(lookup('northwind-direct')).toBe(url('northwind-direct'));
  });

  it('matches a card label with its masked number, and punctuation or accents that differ', () => {
    expect(lookup('Northwind Bank ••1234')).toBe(url('northwind'));
    expect(lookup('Tailspin Financial (...9876)')).toBe(url('tailspin'));
    expect(lookup('Banque Contoso, Inc.')).toBe(url('contoso'));
    expect(lookup('BANQUE CÔNTOSO')).toBe(url('contoso'));
  });

  it('finds a catalog name or alias inside a longer legal or product name', () => {
    expect(lookup('Northwind Bank of Canada')).toBe(url('northwind'));
    expect(lookup('The Tailspin Trust Company ••4242')).toBe(url('tailspin'));
    expect(lookup('Northwind Cashback Visa')).toBe(url('northwind'));
    // The longest name wins: the investing arm, not the bank.
    expect(lookup('Northwind Direct Investing TFSA')).toBe(url('northwind-direct'));
    expect(lookup('Northwind Direct ••1111')).toBe(url('northwind-direct'));
  });

  it('trusts one short word only at the start of the name', () => {
    expect(lookup('TSF Rewards Card')).toBe(url('tailspin'));
    expect(lookup('CB Chequing')).toBe(url('contoso'));
    expect(lookup('Lakeshore CB Group')).toBeUndefined();
    expect(lookup('My TSF Card')).toBeUndefined();
  });

  it('finds a shorter name inside exactly one catalog name', () => {
    expect(lookup('Fabrikam')).toBe(url('fabrikam'));
    expect(lookup('Tailspin')).toBe(url('tailspin'));
    // Two entries contain it: no guess.
    expect(lookup('Credit Union')).toBeUndefined();
  });

  it('returns nothing for unknown names, empty input and entries without a logo', () => {
    expect(lookup('Lakeshore Savings')).toBeUndefined();
    expect(lookup('North')).toBeUndefined();
    expect(lookup('Banking')).toBeUndefined();
    expect(lookup('')).toBeUndefined();
    expect(lookup(null)).toBeUndefined();
    expect(lookup(undefined)).toBeUndefined();
    expect(lookup('Wingtip Bank')).toBeUndefined();
    expect(institutionLogoLookup([])('Northwind Bank')).toBeUndefined();
  });
});
