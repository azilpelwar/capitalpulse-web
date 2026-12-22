import { describe, expect, it } from 'vitest';
import { formatKey } from '@/features/gmail/bankProfiles';
import { columnsToAccount, readStatementFile } from './readFile';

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
    const { account, unread } = columnsToAccount(r.pending, { ...r.pending.mapping, date: 0, description: 1, amount: 2 }, 'Fabrikam');
    expect(unread).toBe(0);
    expect(account).toMatchObject({ bankName: 'Fabrikam', kind: null, kindStated: false, currency: null });
    expect(account.rows).toHaveLength(1);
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
