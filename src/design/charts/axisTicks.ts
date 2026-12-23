/**
 * Compact axis tick labels that stay distinct for adjacent ticks.
 * First pass matches the pre-#19 per-tick formatter exactly. Only when
 * adjacent labels collide do we raise fraction digits; if they still collide
 * at max precision, later duplicates are blanked (using base labels so
 * percents are never padded like `12.3000%`).
 */

import { formatIndianCompact } from '@/design/charts/indianAxis';
import { isAmountsHidden, maskAmount } from '@/design/amountVisibility';

const MAX_FRACTION_DIGITS = 4;

export type AxisValueFormat = 'currency' | 'percent' | 'number';

function formatExactMoney(value: number, currency: string): string {
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
      notation: 'standard',
    }).format(value);
  } catch {
    return value.toFixed(2);
  }
}

/**
 * Pre-#19 axis money formatter. Standard ticks omit `minimumFractionDigits`
 * so USD keeps cents (`$100.00`). Compact sets `minimumFractionDigits: 0` so
 * raised precision yields `$1M` / `$1.2M`, not `$1.0M`.
 */
function formatAxisMoney(
  value: number,
  currency: string,
  fractionDigits: number,
): string {
  const abs = Math.abs(value);
  const compact = abs >= 10000;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      notation: compact ? 'compact' : 'standard',
      maximumFractionDigits: fractionDigits,
      ...(compact ? { minimumFractionDigits: 0 } : {}),
    }).format(value);
  } catch {
    return value.toFixed(fractionDigits);
  }
}

function baseFractionDigits(
  value: number,
  valueFormat: AxisValueFormat,
  indianAxis: boolean,
  currency: string,
): number {
  if (valueFormat === 'percent') {
    return 1;
  }
  if (valueFormat === 'number') {
    return 4;
  }
  if (indianAxis && currency === 'INR') {
    return 1;
  }
  return Math.abs(value) >= 1000 ? 0 : 2;
}

function formatPercentLabel(
  value: number,
  fractionDigits: number,
  baseDigits: number,
): string {
  if (fractionDigits <= baseDigits) {
    return `${value.toFixed(fractionDigits)}%`;
  }
  // Extra precision must not pad trailing zeros (no `12.3000%`).
  const trimmed = value
    .toFixed(fractionDigits)
    .replace(/(\.\d*?)0+$/, '$1')
    .replace(/\.$/, '');
  return `${trimmed}%`;
}

function formatAtDigits(
  value: number,
  currency: string,
  valueFormat: AxisValueFormat,
  indianAxis: boolean,
  fractionDigits: number,
  baseDigits: number,
): string {
  if (valueFormat === 'percent') {
    return formatPercentLabel(value, fractionDigits, baseDigits);
  }
  if (valueFormat === 'number') {
    return value.toFixed(fractionDigits);
  }
  if (indianAxis && currency === 'INR') {
    return formatIndianCompact(value, fractionDigits);
  }
  return formatAxisMoney(value, currency, fractionDigits);
}

function adjacentLabelsCollide(labels: string[]): boolean {
  for (let i = 1; i < labels.length; i += 1) {
    const prev = labels[i - 1];
    const curr = labels[i];
    if (prev !== '' && curr !== '' && prev === curr) {
      return true;
    }
  }
  return false;
}

function blankAdjacentDuplicates(labels: string[]): string[] {
  const result = [...labels];
  for (let i = 1; i < result.length; i += 1) {
    if (result[i] !== '' && result[i] === result[i - 1]) {
      result[i] = '';
    }
  }
  return result;
}

/**
 * Format a list of axis tick values so adjacent labels differ when possible.
 * First pass is the legacy per-tick format. Extra precision is applied only
 * when neighbours collide; remaining collisions blank the later base label.
 */
export function formatDistinctAxisTicks(
  values: number[],
  currency: string,
  valueFormat: AxisValueFormat,
  indianAxis: boolean,
  /** The values are public (a share price), not the user's money: never hidden. */
  reveal = false,
): string[] {
  if (values.length === 0) {
    return [];
  }
  // Hide amounts: blank money ticks rather than show a column of masks.
  if (!reveal && isAmountsHidden() && valueFormat !== 'percent') {
    return values.map(() => '');
  }

  const bases = values.map((value) =>
    baseFractionDigits(value, valueFormat, indianAxis, currency),
  );

  // First pass: exact pre-#19 formatter per tick (own base digits).
  const baseLabels = values.map((value, index) =>
    formatAtDigits(
      value,
      currency,
      valueFormat,
      indianAxis,
      bases[index]!,
      bases[index]!,
    ),
  );
  if (!adjacentLabelsCollide(baseLabels)) {
    return baseLabels;
  }

  const startDigits = Math.max(...bases) + 1;
  for (let digits = startDigits; digits <= MAX_FRACTION_DIGITS; digits += 1) {
    const labels = values.map((value, index) =>
      formatAtDigits(
        value,
        currency,
        valueFormat,
        indianAxis,
        Math.max(bases[index]!, digits),
        bases[index]!,
      ),
    );
    if (!adjacentLabelsCollide(labels)) {
      return labels;
    }
  }

  // Blank using base labels so percents stay `12.3%`, never `12.3000%`.
  return blankAdjacentDuplicates(baseLabels);
}

export function formatExactAxisValue(
  value: number,
  currency: string,
  valueFormat: AxisValueFormat,
  /** The value is public (a share price), not the user's money: never masked. */
  reveal = false,
): string {
  if (valueFormat === 'percent') {
    return `${value.toFixed(2)}%`;
  }
  const mask = reveal ? (text: string) => text : maskAmount;
  if (valueFormat === 'number') {
    return mask(value.toFixed(4));
  }
  return mask(formatExactMoney(value, currency));
}
