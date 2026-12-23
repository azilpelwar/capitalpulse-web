import { useCurrency } from '@/contexts/useCurrency';
import { useCanConvert } from '@/hooks/useCanConvert';
import type { CanConvert, ConvertAmount, CurrencyCode } from '@/types/currency';

export function useDisplayCurrency(override?: CurrencyCode): {
  displayCurrency: CurrencyCode;
  convertAmount: ConvertAmount;
  /** Undefined until exchange rates have arrived. */
  canConvert?: CanConvert;
} {
  const { displayCurrency: contextCurrency, convertAmount } = useCurrency();
  const canConvert = useCanConvert();
  return {
    displayCurrency: override || contextCurrency,
    convertAmount,
    canConvert,
  };
}
