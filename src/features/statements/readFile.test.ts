import { describe, expect, it } from 'vitest';
import { formatKey } from '@/features/gmail/bankProfiles';
import { toCatalog } from '@/features/connections/catalog';
import { TEST_INSTITUTIONS } from '@/features/connections/testCatalog';
import { columnsToAccounts, layoutKey, readStatementFile, type PendingColumns, type ReadContext } from './readFile';

const file = (name: string, text: string, type = 'text/csv') => new File([text], name, { type });
const ctx = { savedMappings: [], bankHint: null };

describe('readStatementFile', () => {
  it('splits a known multi-account export by account and passes the account words on, not a guess', async () => {
    const csv = [
      'Account Type,Account Number,Transaction Date,Cheque Number,Description 1,Description 2,CAD$,USD$',
      'Chequing,00000-1112222,3/2/2026,,EXAMPLE GROCER,,-40.00,',
      'Credit Line,00000-3334444,3/4/2026,,INTEREST CHARGE,,-41.50,',
      'Visa,4500000000001111,3/5/2026,,SAMPLE CAFE,,-6.50,',
    ].join('\n');
    const r = await readStatementFile(file('export.csv', csv), ctx);
    if (r.type !== 'csv') throw new Error(r.type);
    expect(r.accounts.map((a) => [a.kindText, a.kind, a.kindStated, a.last4])).toEqual([
      ['Chequing', null, false, '2222'],
      ['Credit Line', null, false, '4444'],
      ['Visa', null, false, '1111'],
    ]);
    expect(r.accounts[1]!.rows).toEqual([{ date: '2026-03-04', description: 'INTEREST CHARGE', amount: 41.5, direction: 'debit' }]);
  });

  it('states the kind when the format is for one kind only, and takes the card digits from the file name', async () => {
    const csv = 'Posted Date,Payee,Address,Amount\n03/02/2026,EXAMPLE GROCER,TORONTO,-40.00\n';
    const r = await readStatementFile(file('June2026_4321.csv', csv), ctx);
    if (r.type !== 'csv') throw new Error(r.type);
    expect(r.accounts[0]).toMatchObject({ bankName: 'MBNA', kind: 'credit_card', kindStated: true, last4: '4321', currency: 'CAD' });
  });

  it('asks for the columns of a layout it has not seen', async () => {
    const r = await readStatementFile(file('bank.csv', 'When,What,Value\n2026-03-02,EXAMPLE GROCER,-40.00\n'), ctx);
    if (r.type !== 'columns') throw new Error(r.type);
    expect(r.pending.header).toEqual(['When', 'What', 'Value']);
    const { accounts, unread } = columnsToAccounts(r.pending, { ...r.pending.mapping, date: 0, description: 1, amount: 2 }, 'Fabrikam');
    expect(unread).toBe(0);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({ bankName: 'Fabrikam', kind: null, kindStated: false, currency: null });
    expect(accounts[0]!.rows).toHaveLength(1);
  });

  it('uses columns the user confirmed before, with no question', async () => {
    const header = ['When', 'What', 'Value'];
    const saved = {
      formatKey: formatKey(header),
      bankName: 'Fabrikam',
      mapping: { date: 0, description: 1, amount: 2, debit: null, credit: null, negativeIsSpend: true, dateOrder: 'YMD' as const },
    };
    const r = await readStatementFile(file('bank.csv', 'When,What,Value\n2026-03-02,EXAMPLE GROCER,-40.00\n'), { savedMappings: [saved], bankHint: null });
    if (r.type !== 'csv') throw new Error(r.type);
    expect(r.accounts[0]).toMatchObject({ bankName: 'Fabrikam', rows: [{ date: '2026-03-02', amount: 40, direction: 'debit' }] });
  });

  it('passes a PDF on to be read on the server, and turns away one that is too large', async () => {
    const pdf = await readStatementFile(file('s.pdf', '%PDF-1.7 invented', 'application/pdf'), ctx);
    expect(pdf).toEqual({ type: 'pdf', dataBase64: btoa('%PDF-1.7 invented') });
    const big = new File([new Uint8Array(4_300_000)], 'big.pdf', { type: 'application/pdf' });
    expect(await readStatementFile(big, ctx)).toMatchObject({ type: 'error', message: expect.stringContaining('4 MB') });
  });

  it('says so for a file that is neither CSV nor PDF, or is empty', async () => {
    expect(await readStatementFile(file('s.xlsx', 'x', 'application/vnd.ms-excel'), ctx)).toMatchObject({ type: 'error' });
    expect(await readStatementFile(file('empty.csv', ''), ctx)).toEqual({ type: 'error', message: 'This file has no rows.' });
  });
});

/** Invented files in the shapes banks use. None of these layouts has a rule of its own. */
describe('a CSV from any bank', () => {
  const banks = toCatalog(TEST_INSTITUTIONS);
  const context = (over: Partial<ReadContext> = {}): ReadContext => ({ savedMappings: [], bankHint: null, banks, ...over });
  const ask = async (name: string, lines: string[], over: Partial<ReadContext> = {}): Promise<PendingColumns> => {
    const r = await readStatementFile(file(name, lines.join('\n')), context(over));
    if (r.type !== 'columns') throw new Error(`${r.type}: ${JSON.stringify(r)}`);
    return r.pending;
  };
  const rowsOf = (p: PendingColumns) =>
    columnsToAccounts(p, p.mapping, p.bankName).accounts.flatMap((a) => a.rows.map((r) => [r.date, r.description, r.direction === 'debit' ? -r.amount : r.amount]));

  it('reads semicolons, decimal commas and dotted dates', async () => {
    const p = await ask('umsatz.csv', ['Date;Description;Amount', '13.02.2026;EXAMPLE SHOP, CITY;-1.234,56', '14.02.2026;SAMPLE CAFE;-3,50', '15.02.2026;RENT;-1.200']);
    expect(rowsOf(p)).toEqual([['2026-02-13', 'EXAMPLE SHOP, CITY', -1234.56], ['2026-02-14', 'SAMPLE CAFE', -3.5], ['2026-02-15', 'RENT', -1200]]);
  });

  it('reads tabs', async () => {
    const p = await ask('export.txt', ['Date\tDescription\tAmount', '2026-02-13\tEXAMPLE, SHOP\t-1,234.56']);
    expect(rowsOf(p)).toEqual([['2026-02-13', 'EXAMPLE, SHOP', -1234.56]]);
  });

  it('skips the lines about the account above the table and keeps the table header', async () => {
    const p = await ask('stmt.csv', [
      'Description,,Summary Amt.',
      'Beginning balance as of 02/01/2026,,"1,000.00"',
      'Total debits,,"-40.00"',
      '',
      'Date,Description,Amount,Running Bal.',
      '02/01/2026,Beginning balance as of 02/01/2026,,"1,000.00"',
      '02/13/2026,EXAMPLE GROCER,"-40.00","960.00"',
    ]);
    expect(p.header).toEqual(['Date', 'Description', 'Amount', 'Running Bal.']);
    expect(rowsOf(p)).toEqual([['2026-02-13', 'EXAMPLE GROCER', -40]]);
  });

  it('reads a file with no column names: money out, money in and a balance', async () => {
    const p = await ask('accountactivity.csv', ['02/13/2026,EXAMPLE GROCER,40.00,,960.00', '02/14/2026,PAYROLL,,500.00,1460.00']);
    expect(p.hasHeader).toBe(false);
    expect(p.mapping).toMatchObject({ date: 0, description: 1, amount: null, debit: 2, credit: 3 });
    expect(rowsOf(p)).toEqual([['2026-02-13', 'EXAMPLE GROCER', -40], ['2026-02-14', 'PAYROLL', 500]]);
  });

  it('reads a month with only purchases and the masked card number in a column', async () => {
    const p = await ask('cibc.csv', ['2026-02-13,EXAMPLE GROCER,40.00,,4500********1234', '2026-02-14,SAMPLE CAFE,5.00,,4500********1234']);
    expect(p.mapping).toMatchObject({ amount: null, debit: 2, credit: 3 });
    expect(columnsToAccounts(p, p.mapping, null).accounts).toMatchObject([{ last4: '1234' }]);
    expect(rowsOf(p).map((r) => r[2])).toEqual([-40, -5]);
  });

  it('reads compact dates and signed amounts that sit beside DEBIT and CREDIT', async () => {
    const p = await ask('card.csv', [
      'Following data is valid as of 20260301',
      '',
      'First Bank Card,Transaction Type,Date Posted, Transaction Amount,Description',
      "'4500000000009876',DEBIT,20260213,-40.0,EXAMPLE GROCER",
      "'4500000000009876',CREDIT,20260214,500.0,PAYROLL",
    ]);
    expect(rowsOf(p)).toEqual([['2026-02-13', 'EXAMPLE GROCER', -40], ['2026-02-14', 'PAYROLL', 500]]);
    expect(columnsToAccounts(p, p.mapping, null).accounts[0]!.last4).toBe('9876');
  });

  it('gives unsigned amounts a direction from a Dr / Cr column, and takes the currency from the name', async () => {
    const p = await ask('ops.csv', ['Date,Narration,Amount (INR),Dr / Cr,Balance', '13/02/2026,EXAMPLE STORE,250.00,DR,"1,00,000.00"', '14/02/2026,SALARY,"90,000.00",CR,"1,90,000.00"']);
    expect(rowsOf(p)).toEqual([['2026-02-13', 'EXAMPLE STORE', -250], ['2026-02-14', 'SALARY', 90000]]);
    expect(columnsToAccounts(p, p.mapping, null).accounts[0]!.currency).toBe('INR');
  });

  it('uses the withdrawal and deposit columns even when both are called an amount', async () => {
    const p = await ask('t.csv', ['S No.,Value Date,Transaction Date,Cheque Number,Transaction Remarks,Withdrawal Amount (INR ),Deposit Amount (INR ),Balance (INR )', '1,13/02/2026,13/02/2026,-,EXAMPLE STORE,250.00,0.00,750.00', '2,14/02/2026,14/02/2026,-,SALARY,0.00,900.00,1650.00']);
    expect(rowsOf(p)).toEqual([['2026-02-13', 'EXAMPLE STORE', -250], ['2026-02-14', 'SALARY', 900]]);
  });

  it('picks the description, not the DEBIT word or the category', async () => {
    const p = await ask('chk.csv', ['Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #', 'DEBIT,02/13/2026,EXAMPLE GROCER,-40.00,DEBIT_CARD,960.00,', 'CREDIT,02/14/2026,PAYROLL,500.00,ACH_CREDIT,1460.00,']);
    expect(rowsOf(p)).toEqual([['2026-02-13', 'EXAMPLE GROCER', -40], ['2026-02-14', 'PAYROLL', 500]]);
  });

  it('keeps two cards, and two currencies, in one file apart', async () => {
    const p = await ask('all.csv', ['Date,Card No.,Currency,Description,Amount', '2026-02-13,1111,USD,A SHOP,-1.00', '2026-02-14,2222,USD,B SHOP,-2.00', '2026-02-15,2222,EUR,C SHOP,-3.00']);
    expect(columnsToAccounts(p, p.mapping, null).accounts.map((a) => [a.last4, a.currency, a.rows.length])).toEqual([['1111', 'USD', 1], ['2222', 'USD', 1], ['2222', 'EUR', 1]]);
  });

  it('asks for the date order when every date reads both ways, and not when one settles it', async () => {
    const head = 'Date,Description,Amount';
    expect((await ask('a.csv', [head, '03/04/2026,X SHOP,-1.00', '05/04/2026,Y SHOP,-2.00'])).dateUncertain).toBe(true);
    const settled = await ask('b.csv', [head, '03/04/2026,X SHOP,-1.00', '25/04/2026,Y SHOP,-2.00']);
    expect([settled.dateUncertain, settled.mapping.dateOrder]).toEqual([false, 'DMY']);
  });

  describe('whose file it is', () => {
    const shared = ['Posted Date,Payee,Address,Amount', '02/13/2026,EXAMPLE GROCER,CITY,-40.00'];

    it('takes a bank named in the file name over a layout that another bank also uses', async () => {
      const p = await ask('TD_visa_feb.csv', shared);
      expect(p.bankName).toBe('TD Canada Trust');
      expect(columnsToAccounts(p, p.mapping, p.bankName).accounts[0]).toMatchObject({ bankName: 'TD Canada Trust', kind: null, currency: null });
    });

    it('does not take a layout with extra columns for a known one', async () => {
      const p = await ask('February2026_4321.csv', ['Posted Date,Reference Number,Payee,Address,Amount', '02/13/2026,24000000000000000000001,EXAMPLE GROCER,CITY,-40.00']);
      expect(p.bankName).toBeNull();
      expect(rowsOf(p)).toEqual([['2026-02-13', 'EXAMPLE GROCER', -40]]);
    });

    it('asks when the pick and the columns, or the pick and the file, disagree', async () => {
      expect((await ask('feb.csv', shared, { bankHint: 'TD Canada Trust' })).bankName).toBeNull();
      expect((await ask('hdfc.csv', ['Date,Description,Amount', '2026-02-13,X SHOP,-1.00'], { bankHint: 'TD Canada Trust' })).bankName).toBeNull();
      expect((await ask('feb.csv', ['Date,Description,Amount', '2026-02-13,X SHOP,-1.00'], { bankHint: 'TD Canada Trust' })).bankName).toBe('TD Canada Trust');
    });

    it('reads the known bank with no question when nothing disagrees', async () => {
      for (const over of [{}, { bankHint: 'MBNA' }]) {
        expect((await readStatementFile(file('mbna_feb.csv', shared.join('\n')), context(over))).type).toBe('csv');
      }
    });

    it('does not read "TFSA" in a file name as a bank', async () => {
      expect((await ask('tfsa.csv', ['Date,Description,Amount', '2026-02-13,X SHOP,-1.00'])).bankName).toBeNull();
    });
  });

  describe('columns confirmed before', () => {
    const lines = ['Date,Description,Amount', '13/02/2026,EXAMPLE GROCER,-40.00', '14/02/2026,SAMPLE CAFE,-5.00'];
    const savedFrom = (p: PendingColumns, bankName: string) => ({ formatKey: layoutKey(p), bankName, mapping: p.mapping });

    it('are used again for the same bank', async () => {
      const saved = savedFrom(await ask('a.csv', lines), 'Fabrikam');
      const r = await readStatementFile(file('b.csv', lines.join('\n')), context({ savedMappings: [saved] }));
      expect(r).toMatchObject({ type: 'csv', accounts: [{ bankName: 'Fabrikam' }] });
    });

    it('are not used when the file names another bank, or its dates or signs differ', async () => {
      const saved = [savedFrom(await ask('a.csv', lines), 'Fabrikam')];
      await ask('hdfc.csv', lines, { savedMappings: saved });
      await ask('b.csv', ['Date,Description,Amount', '02/13/2026,EXAMPLE GROCER,-40.00'], { savedMappings: saved });
      await ask('b.csv', ['Date,Description,Amount', '13/02/2026,EXAMPLE GROCER,40.00'], { savedMappings: saved });
    });

    it('work for a file with no column names', async () => {
      const bare = ['02/13/2026,EXAMPLE GROCER,40.00,,960.00', '02/14/2026,PAYROLL,,500.00,1460.00'];
      const saved = savedFrom(await ask('a.csv', bare), 'Fabrikam');
      expect((await readStatementFile(file('b.csv', bare.join('\n')), context({ savedMappings: [saved] }))).type).toBe('csv');
    });
  });
});
