/** What a holdings row prints in its number cells, as text. Pure (apart from "hide amounts" masking). */
import { maskAmount } from '@/design/amountVisibility';
import { formatCurrency } from '@/utils/formatters';
import type { HoldingRow } from '@/features/portfolio/holdingsModel';
import { signedMoney, signedPercent, wholeMoney } from '@/features/portfolio/holdingsFormat';
import type { RowTexts } from '@/features/portfolio/holdingsColumns';

export const COST_UNKNOWN = 'Cost unknown';
export const COST_UNKNOWN_HINT =
  'What was paid for this holding is not on record, so it has no gain here and is left out of gain totals.';
const DASH = '–';

/** Quantity as printed: up to 4 decimals (fund units), always with en-US grouping. */
export function quantityText(shares: number): string {
  const safe = Number.isFinite(shares) ? shares : 0;
  return maskAmount(safe.toLocaleString('en-US', { maximumFractionDigits: 4 }));
}

/**
 * What a row prints in its number cells. The table plans its column widths
 * from these same strings, so what is measured is what is drawn.
 */
export function rowTexts(row: HoldingRow, currency: string): RowTexts {
  const { holding } = row;
  const price = holding.currentPrice != null ? formatCurrency(holding.currentPrice, row.currency) : DASH;
  const average =
    row.costKnown && holding.averagePurchasePrice != null
      ? `avg ${formatCurrency(holding.averagePurchasePrice, row.currency)}`
      : `avg ${DASH}`;
  return {
    qty: quantityText(holding.shares),
    price: [price, average],
    value: [wholeMoney(row.valueBase, currency), row.currency !== currency ? wholeMoney(row.value, row.currency) : ''],
    gain:
      row.gainBase === null
        ? [COST_UNKNOWN, '']
        : [signedMoney(row.gainBase, currency), row.gainPercent === null ? '' : signedPercent(row.gainPercent)],
  };
}
