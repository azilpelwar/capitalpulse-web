/**
 * Formatting utilities for currency and numbers
 */

import { CURRENCY_SYMBOLS } from '@/utils/currency';
import { maskAmount } from '@/design/amountVisibility';

export function formatCurrency(
  value: number | null | undefined,
  currency = 'USD',
  options: { showCode?: boolean; reveal?: boolean } = {},
): string {
  const { showCode = false, reveal = false } = options;
  if (value === null || value === undefined) return reveal ? '$0.00' : maskAmount('$0.00');

  const absValue = Math.abs(value);
  const sign = value < 0 ? '-' : '';

  const symbol = CURRENCY_SYMBOLS[currency] || '$';

  // Format with commas (en-US — bank amounts use formatBankAmount / en-IN)
  const formatted = absValue.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const formattedValue = `${sign}${symbol}${formatted}`;

  const result = showCode ? `${formattedValue} ${currency}` : formattedValue;
  // `reveal` keeps real digits for exports and files the user downloads.
  return reveal ? result : maskAmount(result);
}

export function formatPercent(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined) return '0.00%';
  return `${value.toFixed(decimals)}%`;
}

export function formatNumber(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined) return '0';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}
