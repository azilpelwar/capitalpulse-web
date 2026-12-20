import type { CurrencyCode } from '@/types/currency';
import { maskAmount } from '@/design/amountVisibility';

export const SUPPORTED_CURRENCIES = ['USD', 'CAD', 'INR'] as const satisfies readonly CurrencyCode[];

export const isCurrencyCode = (v: unknown): v is CurrencyCode =>
  typeof v === 'string' && (SUPPORTED_CURRENCIES as readonly string[]).includes(v);

export const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  CAD: 'C$',
  INR: '₹',
};

export function getCurrencySymbol(currency: string | undefined): string | undefined {
  return (currency && CURRENCY_SYMBOLS[currency]) || currency;
}

export const SUPPORTED_CURRENCY_OPTIONS: {
  code: CurrencyCode;
  symbol: string;
  name: string;
}[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
];

/** Bank UI amounts use en-IN grouping (pre-R2 behaviour). */
export function formatBankAmount(amount: number | string | undefined): string {
  return maskAmount(
    new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(amount) || 0),
  );
}
