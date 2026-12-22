import type { Holding } from '@/types/portfolio';
import type { ConvertAmount } from '@/types/currency';

/** 1 USD = 1.25 CAD = 80 INR, so converted numbers are easy to read in tests. */
const RATES: Record<string, number> = { USD: 1, CAD: 1.25, INR: 80 };
export const testConvert: ConvertAmount = (amount, from, to) =>
  (amount / (RATES[from] ?? 1)) * (RATES[to] ?? 1);

export function makeHolding(partial: Partial<Holding> & { symbol: string }): Holding {
  const shares = partial.shares ?? 10;
  const averagePurchasePrice = partial.averagePurchasePrice ?? 100;
  return {
    companyName: `${partial.symbol} Corp`,
    shares,
    averagePurchasePrice,
    currency: 'CAD',
    totalInvested: shares * averagePurchasePrice,
    currentValue: shares * averagePurchasePrice,
    broker: 'plaid',
    ...partial,
  };
}

/** Invented holdings: 3 accounts, 3 currencies, sectors on some. */
export const SAMPLE: Holding[] = [
  makeHolding({ symbol: 'AAA', currency: 'CAD', totalInvested: 1000, currentValue: 4000, institutionName: 'North Broker', accountName: 'TFSA', sector: 'Technology', assetType: 'Stocks', dayChange: 40 }),
  makeHolding({ symbol: 'BBB', currency: 'USD', totalInvested: 1000, currentValue: 800, institutionName: 'North Broker', accountName: 'RRSP', sector: 'Energy', assetType: 'Stocks', dayChange: -8 }),
  makeHolding({ symbol: 'AAA', currency: 'CAD', totalInvested: 500, currentValue: 1000, institutionName: 'South Broker', sector: 'Technology', assetType: 'Stocks' }),
  makeHolding({ symbol: 'FND', companyName: 'Index Fund', currency: 'INR', totalInvested: 80000, currentValue: 160000, broker: 'kite', assetType: 'ETFs' }),
];
