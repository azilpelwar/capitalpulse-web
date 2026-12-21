import type { CurrencyCode } from '@/types/currency';
import { maskAmount } from '@/design/amountVisibility';

export const SUPPORTED_CURRENCIES = ['USD', 'CAD', 'INR'] as const satisfies readonly CurrencyCode[];

export const isCurrencyCode = (v: unknown): v is CurrencyCode =>
  typeof v === 'string' && (SUPPORTED_CURRENCIES as readonly string[]).includes(v);

/**
 * Default currency setting, saved per device. A new key on purpose: the old
 * `displayCurrency` key could hold a stale pick from an earlier global switch.
 */
export const DEFAULT_CURRENCY_STORAGE_KEY = 'cp-default-currency';
export const FALLBACK_DEFAULT_CURRENCY: CurrencyCode = 'CAD';

export function readStoredDefaultCurrency(): CurrencyCode {
  try {
    const stored = window.localStorage.getItem(DEFAULT_CURRENCY_STORAGE_KEY);
    return isCurrencyCode(stored) ? stored : FALLBACK_DEFAULT_CURRENCY;
  } catch {
    return FALLBACK_DEFAULT_CURRENCY;
  }
}

export function storeDefaultCurrency(currency: CurrencyCode): void {
  try {
    window.localStorage.setItem(DEFAULT_CURRENCY_STORAGE_KEY, currency);
  } catch {
    // Storage blocked (private mode): the choice lasts for this visit only.
  }
}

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
