import { describe, expect, it } from 'vitest';
import { columnShapes, detectProfile, formatKey, headerIsShareable, profileById, last4FromFileName } from './bankProfiles';
import { parseCsv } from './statementCsv';

function read(csv: string) {
  const [header, ...data] = parseCsv(csv);
  return { header: header!, data };
}

describe('bank profiles', () => {
  it('detects RBC, MBNA and PC Financial by header names only', () => {
    expect(detectProfile(read('Account Type,"Account Number","Transaction Date","Cheque Number","Description 1","Description 2","CAD$","USD$"').header)?.id).toBe('rbc');
    expect(detectProfile(['Posted Date', 'Payee', 'Address', 'Amount'])?.id).toBe('mbna');
    expect(detectProfile(['Description', 'Type', 'Card Holder Name', 'Date', 'Time', 'Amount'])?.id).toBe('pcf');
    expect(detectProfile(['Date', 'Description', 'Amount'])).toBeNull();
  });

  it('RBC: USD rows become their own USD group; foreign rate notes are dropped', () => {
    const { header, data } = read(
      [
        'Account Type,"Account Number","Transaction Date","Cheque Number","Description 1","Description 2","CAD$","USD$"',
        'Visa,4500000000009876,9/3/2026,,"EXAMPLE SOFTWARE","5.00 USD @ 1.400000000000",-7.00,,',
        'Visa,4500000000009876,9/4/2026,,"PAYMENT - THANK YOU",,100.00,,',
        'Chequing,00000-0005555,9/5/2026,,"EXAMPLE US STORE",,,-20.00,',
        'Chequing,00000-0005555,bad,,"X",,,-1,',
      ].join('\n'),
    );
    const out = profileById('rbc')!.convert(header, data);
    expect(out.skipped).toBe(1);
    expect(out.groups.map((g) => [g.label, g.account])).toEqual([
      ['Visa ••9876', { bankName: 'RBC', kind: null, kindText: 'Visa', last4: '9876', currency: 'CAD' }],
      ['Chequing ••5555 (USD)', { bankName: 'RBC', kind: null, kindText: 'Chequing', last4: '5555', currency: 'USD' }],
    ]);
    expect(out.groups[0]!.rows).toEqual([
      { date: '2026-09-03', description: 'EXAMPLE SOFTWARE', amount: 7, direction: 'debit' },
      { date: '2026-09-04', description: 'PAYMENT - THANK YOU', amount: 100, direction: 'credit' },
    ]);
  });

  it('MBNA: negative is a purchase; PC Financial: Type decides direction', () => {
    const m = read('Posted Date,Payee,Address,Amount\n12/01/2026,EXAMPLE CAFE,TORONTO ON,-4.50\n12/02/2026,PAYMENT,,200.00');
    expect(profileById('mbna')!.convert(m.header, m.data).groups[0]!.rows.map((r) => r.direction)).toEqual(['debit', 'credit']);
    const p = read(
      'Description,Type,Card Holder Name,Date,Time,Amount\nEXAMPLE GROCER,PURCHASE,A PERSON,12/01/2026,10:00 AM,-30.00\nPAYMENT,PAYMENT,A PERSON,12/03/2026,9:00 AM,30.00',
    );
    expect(profileById('pcf')!.convert(p.header, p.data).groups[0]!.rows).toEqual([
      { date: '2026-12-01', description: 'EXAMPLE GROCER', amount: 30, direction: 'debit' },
      { date: '2026-12-03', description: 'PAYMENT', amount: 30, direction: 'credit' },
    ]);
  });

  it('masks columns to shapes and keys formats stably', () => {
    expect(columnShapes(4, [['2026-12-01', '12/01/2026', '-4.50', 'EXAMPLE SHOP'], ['2026-12-02', '12/02/2026', '3.00', 'OTHER']])).toEqual([
      'date-iso',
      'date-slash',
      'money-negative',
      'text',
    ]);
    expect(formatKey(['Date', ' Amount '])).toBe(formatKey(['date', 'amount']));
    expect(formatKey(['Date', 'Amount'])).toMatch(/^[a-f0-9]{16}$/);
    expect(headerIsShareable(['Date', 'Amount'])).toBe(true);
    expect(headerIsShareable(['4500123412341234', 'x'])).toBe(false);
  });
});

describe('last4FromFileName', () => {
  it('finds one card number ending and ignores years', () => {
    expect(last4FromFileName('January2026_4321.csv')).toBe('4321');
    expect(last4FromFileName('statement-2026-01.csv')).toBeNull();
    expect(last4FromFileName('1234_4321.csv')).toBeNull();
    expect(last4FromFileName('download12345.csv')).toBeNull();
  });
});
