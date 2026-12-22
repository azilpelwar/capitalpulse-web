import Papa from 'papaparse';
import type { PeriodTransaction } from '@/features/spending/periodContract';
import { round2 } from '@/utils/number';

/** CSV of the purchases listed (every matching row). A file the user asked for: real digits, never masked. */
export function purchasesCsv(
  rows: readonly PeriodTransaction[],
  currency: string,
  categoryLabel: (category: string) => string,
): string {
  return Papa.unparse(
    rows.map((tx) => ({
      Date: tx.date,
      Merchant: tx.merchant,
      Category: categoryLabel(tx.category),
      Account: tx.cardLabel ?? '',
      Amount: round2(tx.amount),
      Currency: currency,
      Status: tx.pending ? 'Pending' : 'Posted',
    })),
  );
}

export function downloadPurchasesCsv(
  rows: readonly PeriodTransaction[],
  currency: string,
  categoryLabel: (category: string) => string,
): void {
  const blob = new Blob([purchasesCsv(rows, currency, categoryLabel)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `purchases-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
