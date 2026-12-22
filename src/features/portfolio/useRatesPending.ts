import { useEffect, useMemo, useState } from 'react';
import type { Holding } from '@/types/portfolio';
import type { ConvertAmount, CurrencyCode } from '@/types/currency';

/** How long the page waits for exchange rates before showing what it has. */
export const RATES_WAIT_MS = 4000;

/**
 * True when a holding in another currency still comes back unconverted, which
 * is what happens before exchange rates arrive. Pure, so it can be tested.
 */
export function needsRates(
  holdings: readonly Pick<Holding, 'currency'>[] | null,
  displayCurrency: CurrencyCode,
  convertAmount: ConvertAmount,
): boolean {
  if (!holdings) return false;
  const seen = new Set<string>();
  for (const holding of holdings) {
    const currency = holding.currency;
    if (!currency || currency === displayCurrency || seen.has(currency)) continue;
    seen.add(currency);
    if (convertAmount(1, currency as CurrencyCode, displayCurrency) === 1) return true;
  }
  return false;
}

/**
 * Totals added up before exchange rates arrive mix currencies as if they were
 * one, so the page keeps its loading state for that short while. It gives up
 * after RATES_WAIT_MS so missing rates can never hide the list for good.
 */
export function useRatesPending(
  holdings: readonly Pick<Holding, 'currency'>[] | null,
  displayCurrency: CurrencyCode,
  convertAmount: ConvertAmount,
): boolean {
  const waiting = useMemo(
    () => needsRates(holdings, displayCurrency, convertAmount),
    [holdings, displayCurrency, convertAmount],
  );
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    if (!waiting || gaveUp) return undefined;
    const timer = setTimeout(() => setGaveUp(true), RATES_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting, gaveUp]);
  return waiting && !gaveUp;
}
