import {
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import { currencyService } from '@/services/currency';
import { getErrorMessage } from '@/lib/api/errors';
import type { ConvertAmount, CurrencyCode, ExchangeRates, FxRateSource } from '@/types/currency';
import { readStoredDefaultCurrency, storeDefaultCurrency } from '@/utils/currency';
import { convertCurrency } from '@/utils/fx';
import { CurrencyContext, type CurrencyContextValue } from '@/contexts/useCurrency';

interface CurrencyProviderProps {
  children: ReactNode;
}

export const CurrencyProvider = ({ children }: CurrencyProviderProps) => {
  // The app's default currency (Settings). Pages and chat start in it; a page switch
  // (Overview) or a chart toggle (chat) can show another currency without changing it.
  const [defaultCurrency, setDefaultCurrencyState] = useState<CurrencyCode>(readStoredDefaultCurrency);
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates>({});
  const [ratesAsOf, setRatesAsOf] = useState<string | null>(null);
  const [ratesSource, setRatesSource] = useState<FxRateSource | null>(null);
  const [isLoadingRates, setIsLoadingRates] = useState(false);
  const [ratesError, setRatesError] = useState<string | null>(null);

  // Load exchange rates
  const loadExchangeRates = useCallback(async (baseCurrency = 'USD') => {
    // Check if Clerk is initialized before making API calls
    if (typeof window === 'undefined' || !window.Clerk) {
      console.debug('Clerk not initialized yet, skipping exchange rate load');
      return;
    }

    // Check if user is authenticated
    try {
      const session = window.Clerk.session;
      if (!session) {
        console.debug('No active session, skipping exchange rate load');
        return;
      }
    } catch (error: unknown) {
      console.debug('Error checking Clerk session:', error);
      return;
    }

    setIsLoadingRates(true);
    setRatesError(null);
    try {
      const quote = await currencyService.getExchangeRates(baseCurrency);
      // Service may return undefined via handleApiError; {} matches convertAmount's empty-rates path
      setExchangeRates(quote?.rates ?? {});
      setRatesAsOf(quote?.asOf ?? null);
      setRatesSource(quote?.source ?? null);
    } catch (error: unknown) {
      // Only log as error if it's not a Clerk initialization issue
      const message = getErrorMessage(error, '');
      if (message && !message.includes('Clerk not initialized')) {
        console.error('Failed to load exchange rates:', error);
        setRatesError(message);
      } else {
        console.debug('Failed to load exchange rates (Clerk not ready):', message);
      }
    } finally {
      setIsLoadingRates(false);
    }
  }, []);

  // Convert amount from one currency to another (pure logic in utils/fx)
  const convertAmount = useCallback<ConvertAmount>(
    (amount, fromCurrency, toCurrency) =>
      convertCurrency(amount, fromCurrency, toCurrency, exchangeRates),
    [exchangeRates],
  );

  // Rates are always USD-based (BUG-08), so changing the default needs no reload.
  const setDefaultCurrency = useCallback((currency: CurrencyCode) => {
    setDefaultCurrencyState(currency);
    storeDefaultCurrency(currency);
  }, []);

  // Load exchange rates on mount and when display currency changes
  // Always load rates relative to USD for consistency
  // Wait for Clerk to be initialized before loading rates
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    
    // Wait for Clerk to be available
    const checkAndLoadRates = () => {
      if (typeof window !== 'undefined' && window.Clerk) {
        // Small delay to ensure Clerk is fully initialized
        timeoutId = setTimeout(() => {
          loadExchangeRates('USD');
        }, 500);
      } else {
        // Retry after a short delay if Clerk isn't ready yet
        timeoutId = setTimeout(() => {
          checkAndLoadRates();
        }, 1000);
      }
    };

    checkAndLoadRates();
    
    // Cleanup function
    return () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [loadExchangeRates]);

  const value: CurrencyContextValue = {
    defaultCurrency,
    setDefaultCurrency,
    displayCurrency: defaultCurrency,
    exchangeRates,
    ratesAsOf,
    ratesSource,
    isLoadingRates,
    ratesError,
    convertAmount,
    loadExchangeRates
  };

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  );
};
