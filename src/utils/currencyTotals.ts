/**
 * Convert mixed-currency portfolio totals into one display currency.
 * performance.byCurrency converts value, invested, P&L, and day change per
 * currency. Without that breakdown, invested and P&L keep the value-ratio fallback.
 */

import type {
  AccountTypeSlice,
  Allocation,
  AnalyticsSummary,
  BrokerSlice,
  CurrencySlice,
  Performance,
} from '@/types/analytics';
import type { CanConvert, ConvertAmount, CurrencyAmounts } from '@/types/currency';
import type { Holding } from '@/types/portfolio';

/**
 * Sum holding current values by currency (PortfolioContext totalValue logic).
 */
export function summarizeHoldings(holdings: Holding[]): CurrencyAmounts {
  const totalValue: CurrencyAmounts = { USD: 0, CAD: 0, INR: 0 };
  holdings.forEach((holding) => {
    const currency = holding.currency;
    const currentValue = holding.currentValue || holding.totalInvested;
    totalValue[currency] = (totalValue[currency] || 0) + currentValue;
  });
  return totalValue;
}

export interface ConvertedMixedTotals {
  /** Investments (holdings) only. */
  totalValue: number;
  /** Chequing/savings balances converted into the display currency. */
  cashValue: number;
  /** Investments + cash. */
  netWorth: number;
  totalInvested: number;
  totalPnl: number;
  dayChange: number;
  returnPercentage: number;
  dayChangePercentage: number;
  /** Set on the value-ratio fallback. Omitted when each currency is converted on its own. */
  conversionRatio?: number;
  /**
   * Currencies with money in them that have no exchange rate. Their amounts
   * are left out of every total above. Omitted when everything converted.
   */
  unconverted?: string[];
}

const EMPTY_TOTALS: ConvertedMixedTotals = {
  totalValue: 0,
  cashValue: 0,
  netWorth: 0,
  totalInvested: 0,
  totalPnl: 0,
  dayChange: 0,
  returnPercentage: 0,
  dayChangePercentage: 0,
};

function ratioPercent(part: number, whole: number): number {
  if (whole === 0) return 0;
  return (part / whole) * 100;
}

/**
 * Total of the allocation's cash section in the display currency. Each
 * currency is converted on its own, like holdings.
 */
export function convertCashTotal(
  cash: Allocation['cash'] | undefined,
  displayCurrency: string,
  convertAmount: ConvertAmount,
  convertible: Convertible = ALWAYS,
): number {
  return (cash?.byCurrency || []).reduce(
    (sum, row) =>
      convertible(row.currency || 'USD', row.value || 0)
        ? sum + convertAmount(row.value || 0, row.currency || 'USD', displayCurrency)
        : sum,
    0,
  );
}

/** Says whether a currency's amount may be added to the total, and notes the ones that may not. */
type Convertible = (currency: string, amount: number) => boolean;
const ALWAYS: Convertible = () => true;

/**
 * An amount with no exchange rate is left out and its currency remembered. It
 * is never added at face value: that would count 5,000,000 INR as 5,000,000 CAD.
 */
function trackUnconverted(displayCurrency: string, canConvert: CanConvert | undefined, missing: Set<string>): Convertible {
  if (!canConvert) return ALWAYS;
  return (currency, amount) => {
    if (canConvert(currency, displayCurrency)) return true;
    if (amount !== 0) missing.add(currency);
    return false;
  };
}

function withReturnPercents(
  totals: {
    totalValue: number;
    totalInvested: number;
    totalPnl: number;
    dayChange: number;
    conversionRatio?: number;
  },
  cashValue: number,
): ConvertedMixedTotals {
  return {
    ...totals,
    cashValue,
    netWorth: totals.totalValue + cashValue,
    returnPercentage: ratioPercent(totals.totalPnl, totals.totalInvested),
    dayChangePercentage: ratioPercent(totals.dayChange, totals.totalValue - totals.dayChange),
  };
}

export function convertMixedCurrencyTotals({
  summary,
  allocation,
  performance,
  displayCurrency,
  convertAmount,
  canConvert,
}: {
  summary?: AnalyticsSummary;
  allocation?: Allocation;
  performance?: Performance | null;
  displayCurrency: string;
  convertAmount: ConvertAmount;
  /** From `useCanConvert`. Without it every amount is added, as before rates load. */
  canConvert?: CanConvert;
}): ConvertedMixedTotals {
  const missing = new Set<string>();
  const convertible = trackUnconverted(displayCurrency, canConvert, missing);
  const done = (totals: ConvertedMixedTotals): ConvertedMixedTotals =>
    missing.size > 0 ? { ...totals, unconverted: [...missing].sort() } : totals;

  const cashValue = convertCashTotal(allocation?.cash, displayCurrency, convertAmount, convertible);
  const byCurrency = performance?.byCurrency;
  if (byCurrency && byCurrency.length > 0) {
    let totalValue = 0;
    let totalInvested = 0;
    let totalPnl = 0;
    let dayChange = 0;
    for (const item of byCurrency) {
      const currency = item.currency || 'USD';
      if (!convertible(currency, item.value || 0)) continue;
      totalValue += convertAmount(item.value || 0, currency, displayCurrency);
      totalInvested += convertAmount(item.invested || 0, currency, displayCurrency);
      totalPnl += convertAmount(item.pnl || 0, currency, displayCurrency);
      dayChange += convertAmount(item.dayChange || 0, currency, displayCurrency);
    }
    return done(withReturnPercents({ totalValue, totalInvested, totalPnl, dayChange }, cashValue));
  }

  if (!summary) {
    return done({ ...EMPTY_TOTALS, cashValue, netWorth: cashValue });
  }

  const slices = allocation?.byCurrency;
  if (slices && slices.length > 0) {
    const counted = slices.filter((item) => convertible(item.currency, item.value || 0));
    const totalValue = counted.reduce(
      (sum, item) => sum + convertAmount(item.value || 0, item.currency, displayCurrency),
      0
    );
    const nativeTotal = counted.reduce((sum, item) => sum + (item.value || 0), 0);
    const conversionRatio = nativeTotal > 0 ? totalValue / nativeTotal : 1;

    return done(withReturnPercents({
      totalValue,
      totalInvested: (summary.totalInvested || 0) * conversionRatio,
      totalPnl: (summary.totalPnl || 0) * conversionRatio,
      dayChange: (summary.dayChange || 0) * conversionRatio,
      conversionRatio,
    }, cashValue));
  }

  return done(withReturnPercents({
    totalValue: convertAmount(summary.totalValue || 0, 'USD', displayCurrency),
    totalPnl: convertAmount(summary.totalPnl || 0, 'USD', displayCurrency),
    totalInvested: convertAmount(summary.totalInvested || 0, 'USD', displayCurrency),
    dayChange: convertAmount(summary.dayChange || 0, 'USD', displayCurrency),
    conversionRatio: 1,
  }, cashValue));
}

function withPercentages<T extends { value?: number }>(
  items: T[],
): (T & { percentage: number })[] {
  const total = items.reduce((sum, item) => sum + (item.value || 0), 0);
  return items.map((item) => ({
    ...item,
    percentage: total > 0 ? ((item.value || 0) / total) * 100 : 0,
  }));
}

/** Convert allocation slices into the display currency and rebuild percentages. */
export function convertAllocationForDisplay(
  allocation: Allocation | null | undefined,
  displayCurrency: string,
  convertAmount: ConvertAmount,
): Allocation | null | undefined {
  if (!allocation) return allocation;

  const byCurrency = withPercentages(
    (allocation.byCurrency || []).map((item) => ({
      ...item,
      value: convertAmount(item.value || 0, item.currency || 'USD', displayCurrency),
    }))
  );

  const nativeTotal = (allocation.byCurrency || []).reduce((sum, item) => sum + (item.value || 0), 0);
  const convertedTotal = byCurrency.reduce((sum, item) => sum + item.value, 0);
  const ratio = nativeTotal > 0 ? convertedTotal / nativeTotal : 1;

  // Convert each currency of a slice at its own rate. Only an older API
  // response without byCurrency falls back to the portfolio-wide ratio, which
  // is wrong for a broker whose currency mix differs from the portfolio's.
  const scaleMixed = <T extends { value?: number; byCurrency?: { currency: string; value: number }[] }>(
    rows: T[] | undefined,
  ) =>
    withPercentages(
      (rows || []).map((item) => ({
        ...item,
        value:
          item.byCurrency && item.byCurrency.length > 0
            ? item.byCurrency.reduce(
                (sum, part) => sum + convertAmount(part.value || 0, part.currency || 'USD', displayCurrency),
                0,
              )
            : (item.value || 0) * ratio,
      }))
    );

  const topHoldings = (allocation.topHoldings || [])
    .map((holding) => ({
      ...holding,
      value: convertAmount(holding.value || 0, holding.currency || 'USD', displayCurrency),
      pnl: convertAmount(holding.pnl || 0, holding.currency || 'USD', displayCurrency),
    }))
    .sort((a, b) => b.value - a.value)
    .map((holding) => ({
      ...holding,
      percentage:
        convertedTotal > 0 ? (holding.value / convertedTotal) * 100 : holding.percentage,
    }));

  const cashAccounts = (allocation.cash?.accounts || []).map((acc) => ({
    ...acc,
    value: convertAmount(acc.balance || 0, acc.currency || 'USD', displayCurrency),
  }));

  if (cashAccounts.length === 0) {
    return {
      ...allocation,
      byCurrency,
      byBroker: scaleMixed(allocation.byBroker),
      byAccountType: scaleMixed(allocation.byAccountType),
      topHoldings,
    };
  }

  // Cash joins its currency's slice, its institution's slice, and one "Cash" account-type slice.
  const addTo = <T extends { value: number }>(
    rows: T[],
    match: (row: T) => boolean,
    amount: number,
    make: () => T,
  ): T[] => {
    const i = rows.findIndex(match);
    if (i === -1) return [...rows, { ...make(), value: amount }];
    return rows.map((row, j) => (j === i ? { ...row, value: row.value + amount } : row));
  };

  // Percentages are rebuilt below by withPercentages.
  let currencyRows: CurrencySlice[] = byCurrency;
  let brokerRows: BrokerSlice[] = scaleMixed(allocation.byBroker);
  let typeRows: AccountTypeSlice[] = scaleMixed(allocation.byAccountType);
  for (const acc of cashAccounts) {
    const ccy = (acc.currency || 'USD').toUpperCase();
    currencyRows = addTo(currencyRows, (r) => r.currency === ccy, acc.value, () => ({ currency: ccy, value: 0 }));
    brokerRows = addTo(
      brokerRows,
      (r) => (r.broker || '').toLowerCase() === (acc.institution || '').toLowerCase(),
      acc.value,
      () => ({ broker: acc.institution || 'Bank', value: 0 }),
    );
    typeRows = addTo(typeRows, (r) => r.type === CASH_SLICE, acc.value, () => ({ type: CASH_SLICE, value: 0 }));
  }
  const byValue = <T extends { value?: number }>(rows: T[]) =>
    [...rows].sort((a, b) => (b.value || 0) - (a.value || 0));

  return {
    ...allocation,
    byCurrency: withPercentages(byValue(currencyRows)),
    byBroker: withPercentages(byValue(brokerRows)),
    byAccountType: withPercentages(byValue(typeRows)),
    topHoldings,
  };
}

/** Account-type slice name for chequing and savings balances. */
export const CASH_SLICE = 'Cash';

export function convertPerformanceForDisplay(
  performance: Performance | null | undefined,
  displayCurrency: string,
  convertAmount: ConvertAmount,
): Performance | null | undefined {
  if (!performance) return performance;

  const convertRow = (row: NonNullable<Performance['winners']>[number]) => ({
    ...row,
    pnl: convertAmount(row.pnl || 0, row.currency || 'USD', displayCurrency),
    currentValue: convertAmount(row.currentValue || 0, row.currency || 'USD', displayCurrency),
  });

  const winners = (performance.winners || []).map(convertRow).sort((a, b) => b.pnl - a.pnl);
  const losers = (performance.losers || []).map(convertRow).sort((a, b) => a.pnl - b.pnl);

  return {
    ...performance,
    winners,
    losers,
    byCurrency: (performance.byCurrency || []).map((row) => ({
      ...row,
      pnl: convertAmount(row.pnl || 0, row.currency || 'USD', displayCurrency),
      invested: convertAmount(row.invested || 0, row.currency || 'USD', displayCurrency),
    })),
  };
}
