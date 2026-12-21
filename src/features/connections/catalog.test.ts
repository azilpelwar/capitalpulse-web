import { describe, expect, it } from 'vitest';
import { catalogEntry, searchCatalog, statementBanks, toCatalog, type ApiInstitution } from './catalog';
import { TEST_INSTITUTIONS } from './testCatalog';

const CATALOG = toCatalog(TEST_INSTITUTIONS);
const entry = (id: string) => catalogEntry(id, CATALOG);

describe('connection catalog (from the API)', () => {
  it('maps API rows to entries', () => {
    expect(entry('rbc')).toMatchObject({ method: 'plaid-spending', gmailBank: 'rbc', statementProfile: 'rbc' });
    expect(entry('rbc')?.statementSteps?.[0]).toMatch(/RBC Online Banking/);
    expect(entry('mbna')).toMatchObject({ method: 'plaid-spending', statementProfile: 'mbna', gmailBank: 'mbna' });
    expect(entry('td')).toMatchObject({ gmailBank: undefined, statementProfile: undefined, statementSteps: undefined });
    expect(entry('questrade')).toMatchObject({ method: 'plaid-investments', fallback: 'questrade' });
    expect(entry('zerodha')?.method).toBe('kite');
    expect(entry('sbi')?.method).toBe('alerts');
    expect(entry('rbc')?.logoUrl).toBe('https://logos.example.test/logos/inst-rbc-abc.png');
    expect(entry('td')?.logoUrl).toBeUndefined();
  });

  it('drops rows this app version cannot show; ignores unknown CSV readers', () => {
    const extra: ApiInstitution[] = [
      { ...TEST_INSTITUTIONS[3]!, id: 'future', method: 'open-banking' },
      { ...TEST_INSTITUTIONS[3]!, id: 'odd-group', group: 'crypto' },
      { ...TEST_INSTITUTIONS[3]!, id: 'newcsv', statementProfile: 'scotia', statementSteps: ['Sign in.'] },
    ];
    const list = toCatalog(extra);
    expect(list.map((e) => e.id)).toEqual(['newcsv']);
    expect(list[0]).toMatchObject({ statementProfile: undefined, statementSteps: ['Sign in.'] });
  });

  it('statement banks are the ones with a reader or download steps', () => {
    expect(statementBanks(CATALOG).map((e) => e.id)).toEqual(['rbc', 'mbna', 'pcf']);
  });

  it('searches names and aliases, ignoring case and punctuation', () => {
    expect(searchCatalog('royal bank', CATALOG).map((e) => e.id)).toContain('rbc');
    expect(searchCatalog('KITE', CATALOG).map((e) => e.id)).toEqual(['zerodha']);
    expect(searchCatalog('pc mastercard', CATALOG).map((e) => e.id)).toEqual(['pcf']);
    expect(searchCatalog('amazon', CATALOG).map((e) => e.id)).toEqual(['mbna']);
    expect(searchCatalog('', CATALOG)).toHaveLength(CATALOG.length);
    expect(searchCatalog('zzzz', CATALOG)).toEqual([]);
  });
});
