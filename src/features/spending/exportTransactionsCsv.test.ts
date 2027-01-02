import { describe, expect, it } from 'vitest';
import { transactionsCsv } from '@/features/spending/exportTransactionsCsv';
import { makeTransaction } from '@/features/spending/transactionTestFixtures';

describe('transactionsCsv', () => {
  it('has an amount column that adds up in the currency of the page', () => {
    const csv = transactionsCsv(
      [
        makeTransaction({ id: 'a', amount: 40.5, direction: 'out', currency: 'CAD' }),
        makeTransaction({ id: 'b', amount: 10, direction: 'in', currency: 'CAD' }),
        makeTransaction({ id: 'c', amount: 902.6, direction: 'out', currency: 'INR' }),
      ],
      (key) => key,
      'CAD',
    );
    const [head, ...rows] = csv.split('\r\n').map((line) => line.split(','));
    const column = head?.indexOf('Amount in CAD') ?? -1;
    expect(rows.map((row) => row[column])).toEqual(['-40.5', '10', '']);
  });
});
