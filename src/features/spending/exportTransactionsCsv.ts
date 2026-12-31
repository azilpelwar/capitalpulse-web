import Papa from 'papaparse';
import { COUNTS_AS_LABEL } from '@/features/spending/countsAs';
import type { SpendingTransactionItem } from '@/features/spending/transactionContract';
import { round2 } from '@/utils/number';

/** CSV of the transactions listed (every matching row). A file the user asked for: real digits, never masked. */
export function transactionsCsv(
  rows: readonly SpendingTransactionItem[],
  categoryLabel: (category: string) => string,
  currency: string,
): string {
  return Papa.unparse(
    rows.map((tx) => ({
      Date: tx.date,
      Name: tx.merchant,
      'Bank text': tx.description,
      Account: tx.cardLabel,
      Direction: tx.direction === 'out' ? 'Out' : 'In',
      'Counts as': COUNTS_AS_LABEL[tx.countsAs],
      Category: tx.countsAs === 'spending' || tx.countsAs === 'refund' ? categoryLabel(tx.category) : '',
      // Adds up: money out is negative, and an amount with no exchange rate stays out of it.
      [`Amount in ${currency}`]: tx.currency === currency ? round2(tx.direction === 'out' ? -tx.amount : tx.amount) : '',
      Amount: round2(tx.amount),
      Currency: tx.currency,
      'Original amount': tx.original ? round2(tx.original.amount) : '',
      'Original currency': tx.original?.currency ?? '',
      Status: tx.pending ? 'Pending' : 'Posted',
    })),
    { escapeFormulae: true },
  );
}

export function downloadTransactionsCsv(
  rows: readonly SpendingTransactionItem[],
  categoryLabel: (category: string) => string,
  currency: string,
): void {
  const blob = new Blob([transactionsCsv(rows, categoryLabel, currency)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `transactions-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
