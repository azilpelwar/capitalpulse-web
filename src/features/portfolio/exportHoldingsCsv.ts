import Papa from 'papaparse';
import type { HoldingRow } from '@/features/portfolio/holdingsModel';
import { round2 } from '@/utils/number';

/**
 * Unknown cost: the cost and gain cells are left empty, never 0. `Name` is the
 * headline the page shows; `Symbol` is the API's own id of the holding.
 */
const amount = (value: number | null | undefined) => (value == null ? '' : round2(value));

/** CSV of the rows on screen. A file the user asked for: real digits, never masked. */
export function holdingsCsv(rows: readonly HoldingRow[], displayCurrency: string): string {
  const withSector = rows.some((row) => row.sector !== null);
  const withType = rows.some((row) => row.type !== null);
  const withAccountType = rows.some((row) => row.accountType !== null);
  return Papa.unparse(
    rows.map((row) => ({
      Symbol: row.symbol,
      Company: row.name,
      Account: row.account.label,
      ...(withAccountType ? { 'Account type': row.accountType?.label ?? '' } : {}),
      ...(withSector ? { Sector: row.sector ?? '' } : {}),
      ...(withType ? { 'Asset type': row.type ?? '' } : {}),
      Shares: row.holding.shares,
      'Avg cost': row.costKnown ? amount(row.holding.averagePurchasePrice) : '',
      Price: row.holding.currentPrice != null ? round2(row.holding.currentPrice) : '',
      Currency: row.currency,
      Value: round2(row.value),
      [`Value (${displayCurrency})`]: round2(row.valueBase),
      [`Cost (${displayCurrency})`]: amount(row.costBase),
      [`Gain (${displayCurrency})`]: amount(row.gainBase),
      'Gain %': amount(row.gainPercent),
      'Share of total %': round2(row.share),
    })),
  );
}

export function downloadHoldingsCsv(rows: readonly HoldingRow[], displayCurrency: string): void {
  const blob = new Blob([holdingsCsv(rows, displayCurrency)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `holdings-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
