import { describe, expect, it } from 'vitest';
import { CATALOG, catalogEntry, searchCatalog } from './catalog';

describe('connection catalog', () => {
  it('is Plaid first for everything Plaid lists', () => {
    const notPlaid = CATALOG.filter((e) => !e.method.startsWith('plaid')).map((e) => e.group + ':' + e.method);
    expect(new Set(notPlaid)).toEqual(new Set(['in-banks:alerts', 'brokers:kite']));
  });

  it('routes each of the owner’s institutions to the right method', () => {
    expect(catalogEntry('wealthsimple')?.method).toBe('plaid-investments');
    expect(catalogEntry('rbc')?.method).toBe('plaid-spending');
    expect(catalogEntry('rbc')?.gmailBank).toBe('rbc');
    expect(catalogEntry('rbc')?.statementProfile).toBe('rbc');
    expect(catalogEntry('mbna')).toMatchObject({ method: 'plaid-spending', statementProfile: 'mbna' });
    expect(catalogEntry('pcf')).toMatchObject({ method: 'plaid-spending', statementProfile: 'pcf' });
    expect(catalogEntry('questrade')).toMatchObject({ method: 'plaid-investments', fallback: 'questrade' });
    expect(catalogEntry('zerodha')?.method).toBe('kite');
    expect(catalogEntry('sbi')?.method).toBe('alerts');
  });

  it('searches names and aliases, ignoring case and punctuation', () => {
    expect(searchCatalog('royal bank').map((e) => e.id)).toContain('rbc');
    expect(searchCatalog('KITE').map((e) => e.id)).toEqual(['zerodha']);
    expect(searchCatalog('pc mastercard').map((e) => e.id)).toEqual(['pcf']);
    expect(searchCatalog('')).toHaveLength(CATALOG.length);
    expect(searchCatalog('zzzz')).toEqual([]);
  });

  it('has unique ids', () => {
    expect(new Set(CATALOG.map((e) => e.id)).size).toBe(CATALOG.length);
  });
});
