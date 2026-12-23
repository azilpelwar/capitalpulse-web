export type CurrencyCode = 'USD' | 'CAD' | 'INR';
/** Keyed by currency code. Backend may send codes outside CurrencyCode, so keys are strings. */
export type CurrencyAmounts = Record<string, number>;
/** Relative to USD: 1 USD = rates[code] */
export type ExchangeRates = Record<string, number>;
export type ConvertAmount = (amount: number, from: string, to: string) => number;
/** False when there is no exchange rate to convert `from` into `to`. */
export type CanConvert = (from: string, to: string) => boolean;
/** Where `/currency-convert` getRates loaded the quote from. */
export type FxRateSource = 'db' | 'live';

export interface ExchangeRateQuote {
  rates: ExchangeRates;
  /** YYYY-MM-DD, or null when the API omitted a quote date. */
  asOf: string | null;
  source: FxRateSource | null;
}
