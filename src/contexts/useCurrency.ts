import { createContext, useContext } from 'react';
import type { ConvertAmount, CurrencyCode, ExchangeRates, FxRateSource } from '@/types/currency';

export interface CurrencyContextValue {
  /** The user's default currency from Settings, saved on this device. */
  defaultCurrency: CurrencyCode;
  setDefaultCurrency: (currency: CurrencyCode) => void;
  /** Currency amounts start in. Same as defaultCurrency; pages that offer a switch keep their own override. */
  displayCurrency: CurrencyCode;
  exchangeRates: ExchangeRates;
  /** YYYY-MM-DD from the latest getRates quote, or null before rates load. */
  ratesAsOf: string | null;
  ratesSource: FxRateSource | null;
  isLoadingRates: boolean;
  ratesError: string | null;
  convertAmount: ConvertAmount;
  loadExchangeRates: (baseCurrency?: string) => Promise<void>;
}

export const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export const useCurrency = (): CurrencyContextValue => {
  const context = useContext(CurrencyContext);
  if (!context) {
    throw new Error('useCurrency must be used within a CurrencyProvider');
  }
  return context;
};
