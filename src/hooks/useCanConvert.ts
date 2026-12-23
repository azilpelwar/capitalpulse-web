import { useMemo } from 'react';
import { useCurrency } from '@/contexts/useCurrency';
import type { CanConvert } from '@/types/currency';
import { canConvertCurrency } from '@/utils/fx';

/**
 * Whether an amount in one currency can be converted into another, once
 * exchange rates have arrived. Undefined until then: before rates load nothing
 * can be said about a currency, and pages keep their loading state.
 */
export function useCanConvert(): CanConvert | undefined {
  const { exchangeRates } = useCurrency();
  return useMemo(() => {
    if (!exchangeRates || Object.keys(exchangeRates).length === 0) return undefined;
    return (from: string, to: string) => canConvertCurrency(from, to, exchangeRates);
  }, [exchangeRates]);
}
