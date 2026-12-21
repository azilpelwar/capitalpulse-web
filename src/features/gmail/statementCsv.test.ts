import { describe, expect, it } from 'vitest';
import {
  csvToRows,
  guessMapping,
  looksLikeHeader,
  parseCsv,
  parseStatementAmount,
  parseStatementDate,
} from './statementCsv';

describe('parseCsv', () => {
  it('handles quotes, doubled quotes, CRLF, BOM and blank lines', () => {
    const text = '\uFEFFDate,Description,Amount\r\n2026-12-01,"EXAMPLE, INC ""A""",-12.50\r\n\r\n2026-12-02,SHOP,3\n';
    expect(parseCsv(text)).toEqual([
      ['Date', 'Description', 'Amount'],
      ['2026-12-01', 'EXAMPLE, INC "A"', '-12.50'],
      ['2026-12-02', 'SHOP', '3'],
    ]);
  });
});

describe('parseStatementDate', () => {
  it('reads common bank date shapes', () => {
    expect(parseStatementDate('2026-12-05', 'MDY')).toBe('2026-12-05');
    expect(parseStatementDate('12/05/2026', 'MDY')).toBe('2026-12-05');
    expect(parseStatementDate('05/12/2026', 'DMY')).toBe('2026-12-05');
    expect(parseStatementDate('05-12-26', 'DMY')).toBe('2026-12-05');
    expect(parseStatementDate('5 Dec 2026', 'MDY')).toBe('2026-12-05');
    expect(parseStatementDate('05-Dec-26', 'MDY')).toBe('2026-12-05');
    expect(parseStatementDate('Dec 5, 2026', 'MDY')).toBe('2026-12-05');
    expect(parseStatementDate('31/02/2026', 'DMY')).toBeNull();
    expect(parseStatementDate('nope', 'MDY')).toBeNull();
  });
});

describe('parseStatementAmount', () => {
  it('reads signs, symbols, brackets and CR/DR', () => {
    expect(parseStatementAmount('$1,234.50')).toBe(1234.5);
    expect(parseStatementAmount('-12')).toBe(-12);
    expect(parseStatementAmount('(12.00)')).toBe(-12);
    expect(parseStatementAmount('12.00 CR')).toBe(-12);
    expect(parseStatementAmount('12.00 Dr')).toBe(12);
    expect(parseStatementAmount('₹1,00,000.00')).toBe(100000);
    expect(parseStatementAmount('')).toBeNull();
    expect(parseStatementAmount('n/a')).toBeNull();
  });
});

describe('mapping and conversion', () => {
  it('signed amount column, spending negative (typical chequing export)', () => {
    const [header = [], ...data] = parseCsv(
      'Transaction Date,Description 1,CAD$\n12/01/2026,EXAMPLE GROCER,-45.10\n12/02/2026,PAYROLL,1500.00\n12/03/2026,EXAMPLE CAFE,-4.25\n',
    );
    expect(looksLikeHeader(header)).toBe(true);
    const map = guessMapping(header, data);
    expect(map).toMatchObject({ date: 0, description: 1, amount: 2, debit: null, negativeIsSpend: true, dateOrder: 'MDY' });
    expect(csvToRows(data, map)).toEqual({
      rows: [
        { date: '2026-12-01', description: 'EXAMPLE GROCER', amount: 45.1, direction: 'debit' },
        { date: '2026-12-02', description: 'PAYROLL', amount: 1500, direction: 'credit' },
        { date: '2026-12-03', description: 'EXAMPLE CAFE', amount: 4.25, direction: 'debit' },
      ],
      skipped: [],
    });
  });

  it('card export with positive purchases', () => {
    const [header = [], ...data] = parseCsv('Date,Merchant,Amount\n2026-12-01,SHOP,20\n2026-12-02,SHOP2,15\n2026-12-03,PAYMENT,-100\n');
    const map = guessMapping(header, data);
    expect(map.negativeIsSpend).toBe(false);
    expect(csvToRows(data, map).rows.map((r) => r.direction)).toEqual(['debit', 'debit', 'credit']);
  });

  it('separate debit and credit columns, day-first dates, bad rows reported', () => {
    const [header = [], ...data] = parseCsv(
      'Txn Date,Narration,Withdrawal Amt,Deposit Amt\n25/11/2026,UPI EXAMPLE,250.00,\n26/11/2026,SALARY,,90000.00\nbad,ROW,1,\n',
    );
    const map = guessMapping(header, data);
    expect(map).toMatchObject({ amount: null, debit: 2, credit: 3, dateOrder: 'DMY' });
    expect(csvToRows(data, map)).toEqual({
      rows: [
        { date: '2026-11-25', description: 'UPI EXAMPLE', amount: 250, direction: 'debit' },
        { date: '2026-11-26', description: 'SALARY', amount: 90000, direction: 'credit' },
      ],
      skipped: [3],
    });
  });

  it('detects a file with no header row', () => {
    expect(looksLikeHeader(['2026-12-01', 'SHOP', '1'])).toBe(false);
  });
});
