/**
 * Invented portfolio for the DEV preview. Every company, fund and broker name
 * here is made up; none of it comes from a real account.
 */
import type {
  Allocation,
  AnalyticsSummary,
  HistoryRange,
  NetWorthHistory,
  Performance,
} from '@/types/analytics';
import type { Holding, PortfolioResponse } from '@/types/portfolio';
import type { FixtureRequest } from '@/dev/fixtureFetch';
import { isoDaysAgo, isoTimeAgo, noise } from '@/dev/fixtures/dates';

/** 1 USD = rate. */
export const FX_RATES: Record<string, number> = { USD: 1, CAD: 1.38, INR: 84.5 };

const toUsd = (amount: number, currency: string) => amount / (FX_RATES[currency] ?? 1);

function holding(
  symbol: string,
  companyName: string,
  shares: number,
  averagePurchasePrice: number,
  currentPrice: number,
  currency: string,
  broker: string,
  institutionName: string,
  assetType: string,
): Holding {
  const totalInvested = Math.round(shares * averagePurchasePrice * 100) / 100;
  const currentValue = Math.round(shares * currentPrice * 100) / 100;
  return {
    symbol,
    companyName,
    logoUrl: null,
    shares,
    averagePurchasePrice,
    currentPrice,
    currency,
    totalInvested,
    currentValue,
    pnl: Math.round((currentValue - totalInvested) * 100) / 100,
    broker,
    institutionName,
    assetType,
    // Synced accounts are a few hours old; a hand-entered holding is as old as its last edit.
    lastUpdated: isoTimeAgo(broker === 'manual' ? 24 * 9 : 2 + (institutionName.length % 5)),
  };
}

export const HOLDINGS: Holding[] = [
  holding('NWT', 'Northwind Technologies', 120, 96.4, 148.2, 'USD', 'plaid', 'Maple Brokerage', 'Stocks'),
  holding('AIDX', 'Aurora Broad Market Index ETF', 310, 71.1, 84.35, 'CAD', 'plaid', 'Maple Brokerage', 'ETFs'),
  holding('BRB', 'Borealis Bank', 220, 82.5, 91.1, 'CAD', 'plaid', 'Maple Brokerage', 'Stocks'),
  holding('MLE', 'Meridian Light & Energy', 400, 38.2, 34.6, 'CAD', 'plaid', 'Harbour Direct Investing', 'Stocks'),
  holding('CSH', 'Cascade Health Group', 85, 112.0, 126.75, 'USD', 'plaid', 'Harbour Direct Investing', 'Stocks'),
  holding('HCG', 'Hearth Consumer Goods', 150, 54.3, 49.9, 'USD', 'manual', 'Added by hand', 'Stocks'),
  holding('SMTI', 'Summit Industrials', 60, 140.0, 171.4, 'USD', 'plaid', 'Maple Brokerage', 'Stocks'),
  holding('ERT', 'Evergreen Real Estate Trust', 500, 14.8, 13.1, 'CAD', 'plaid', 'Harbour Direct Investing', 'Stocks'),
  holding('GLBD', 'Granite Aggregate Bond ETF', 260, 24.9, 25.4, 'CAD', 'plaid', 'Maple Brokerage', 'Bonds'),
  holding('LOTUSIT', 'Lotus Infotech', 340, 1480, 1935, 'INR', 'kite', 'Kite', 'Stocks'),
  holding('GANGAFIN', 'Ganga Finance', 900, 612, 688, 'INR', 'kite', 'Kite', 'Stocks'),
  holding('INDIGRO', 'Indus Growth Flexi Cap Fund', 5200, 61.4, 79.2, 'INR', 'cas', 'Mutual funds', 'Mutual Funds'),
  holding('SAHYAEN', 'Sahyadri Renewables', 1500, 228, 196, 'INR', 'kite', 'Kite', 'Stocks'),
];

const value = (h: Holding) => h.currentValue ?? 0;
const sum = (list: number[]) => list.reduce((total, n) => total + n, 0);
const round = (n: number) => Math.round(n * 100) / 100;

const totalUsd = sum(HOLDINGS.map((h) => toUsd(value(h), h.currency)));
const investedUsd = sum(HOLDINGS.map((h) => toUsd(h.totalInvested, h.currency)));

function groupBy<K extends string>(key: (h: Holding) => K) {
  const groups = new Map<K, Holding[]>();
  for (const h of HOLDINGS) groups.set(key(h), [...(groups.get(key(h)) ?? []), h]);
  return [...groups.entries()];
}

function byCurrencyOf(list: Holding[]) {
  const currencies = [...new Set(list.map((h) => h.currency))];
  return currencies.map((currency) => {
    const own = list.filter((h) => h.currency === currency);
    return { currency, value: round(sum(own.map(value))), holdingsCount: own.length };
  });
}

export const SUMMARY: AnalyticsSummary = {
  totalValue: round(totalUsd),
  totalInvested: round(investedUsd),
  totalPnl: round(totalUsd - investedUsd),
  returnPercentage: round(((totalUsd - investedUsd) / investedUsd) * 100),
  dayChange: round(totalUsd * 0.0038),
  dayChangePercentage: 0.38,
  holdingsCount: HOLDINGS.length,
  currenciesCount: 3,
  brokersCount: 4,
  pricesAsOf: isoDaysAgo(1),
  pricesAsOfByMarket: { US: isoDaysAgo(1), CA: isoDaysAgo(1), IN: isoDaysAgo(1) },
  stalePriceCount: 0,
  fxAsOf: isoDaysAgo(1),
  lastSnapshotDate: isoDaysAgo(1),
  lastSync: { status: 'success', finishedAt: isoTimeAgo(6) },
};

export const ALLOCATION: Allocation = {
  byCurrency: groupBy((h) => h.currency).map(([currency, list]) => ({
    currency,
    value: round(sum(list.map(value))),
    percentage: round((sum(list.map((h) => toUsd(value(h), h.currency))) / totalUsd) * 100),
  })),
  byBroker: groupBy((h) => h.institutionName ?? 'Other').map(([broker, list]) => ({
    broker,
    value: round(sum(list.map((h) => toUsd(value(h), h.currency)))),
    percentage: round((sum(list.map((h) => toUsd(value(h), h.currency))) / totalUsd) * 100),
    byCurrency: byCurrencyOf(list),
  })),
  byAccountType: groupBy((h) => h.assetType ?? 'Other').map(([type, list]) => ({
    type,
    value: round(sum(list.map((h) => toUsd(value(h), h.currency)))),
    percentage: round((sum(list.map((h) => toUsd(value(h), h.currency))) / totalUsd) * 100),
    byCurrency: byCurrencyOf(list),
  })),
  topHoldings: [...HOLDINGS]
    .sort((a, b) => toUsd(value(b), b.currency) - toUsd(value(a), a.currency))
    .slice(0, 5)
    .map((h) => ({
      symbol: h.symbol,
      companyName: h.companyName,
      value: value(h),
      pnl: h.pnl,
      currency: h.currency,
      percentage: round((toUsd(value(h), h.currency) / totalUsd) * 100),
    })),
  cash: {
    accounts: [
      {
        id: 'cash-1',
        institution: 'Northgate Bank',
        accountName: 'Everyday Chequing',
        accountType: 'checking',
        mask: '0042',
        currency: 'CAD',
        balance: 8420.55,
        asOf: isoTimeAgo(5),
      },
      {
        id: 'cash-2',
        institution: 'Northgate Bank',
        accountName: 'High Interest Savings',
        accountType: 'savings',
        mask: '0077',
        currency: 'CAD',
        balance: 16560.0,
        asOf: isoTimeAgo(5),
      },
    ],
    byCurrency: [{ currency: 'CAD', value: 24980.55, accountsCount: 2 }],
  },
};

const pnlPercent = (h: Holding) => round(((h.pnl ?? 0) / h.totalInvested) * 100);
const performanceRow = (h: Holding) => ({
  symbol: h.symbol,
  companyName: h.companyName,
  pnl: h.pnl ?? 0,
  pnlPercentage: pnlPercent(h),
  currentValue: value(h),
  currency: h.currency,
});

export const PERFORMANCE: Performance = {
  winners: [...HOLDINGS].filter((h) => (h.pnl ?? 0) > 0).sort((a, b) => pnlPercent(b) - pnlPercent(a)).slice(0, 5).map(performanceRow),
  losers: [...HOLDINGS].filter((h) => (h.pnl ?? 0) < 0).sort((a, b) => pnlPercent(a) - pnlPercent(b)).slice(0, 5).map(performanceRow),
  byCurrency: groupBy((h) => h.currency).map(([currency, list]) => ({
    currency,
    pnl: round(sum(list.map((h) => h.pnl ?? 0))),
    invested: round(sum(list.map((h) => h.totalInvested))),
    value: round(sum(list.map(value))),
    dayChange: round(sum(list.map(value)) * 0.0038),
    holdingsCount: list.length,
  })),
};

const RANGE_DAYS: Record<HistoryRange, number> = { '1M': 30, '3M': 91, '6M': 182, '1Y': 365 };

export function netWorthHistory(range: HistoryRange, currency: string): NetWorthHistory {
  const days = RANGE_DAYS[range] ?? 91;
  const end = totalUsd * (FX_RATES[currency] ?? 1);
  const points = Array.from({ length: days + 1 }, (_, index) => {
    const age = days - index;
    // Gentle growth towards today plus a little day-to-day movement.
    const trend = 1 - (age / 365) * 0.16;
    const wobble = 1 + (noise(age, 3) - 0.5) * 0.018 + Math.sin(age / 17) * 0.012;
    const estimated = age > 150;
    return {
      date: isoDaysAgo(age),
      value: round(age === 0 ? end : end * trend * wobble),
      estimated,
      source: estimated ? ('rebuilt' as const) : ('actual' as const),
    };
  });
  return {
    currency,
    range,
    points,
    firstActualDate: isoDaysAgo(Math.min(days, 150)),
    firstRebuiltDate: days > 150 ? isoDaysAgo(days) : null,
    method: 'snapshots',
  };
}

const EMPTY_SUMMARY: AnalyticsSummary = {
  totalValue: 0,
  totalInvested: 0,
  totalPnl: 0,
  returnPercentage: 0,
  dayChange: 0,
  dayChangePercentage: 0,
  holdingsCount: 0,
  currenciesCount: 0,
  brokersCount: 0,
  pricesAsOf: null,
  fxAsOf: isoDaysAgo(1),
  lastSnapshotDate: null,
  lastSync: null,
};

/** GET /portfolio */
export function portfolioFixture({ scenario }: FixtureRequest): PortfolioResponse {
  return { success: true, data: scenario === 'empty' ? [] : HOLDINGS, timestamp: new Date().toISOString() };
}

/** GET /analytics?action=allocation|performance|summary|history */
export function analyticsFixture({ url, scenario }: FixtureRequest): unknown {
  const empty = scenario === 'empty';
  switch (url.searchParams.get('action')) {
    case 'allocation':
      return empty ? { byCurrency: [], byBroker: [], byAccountType: [], topHoldings: [] } : ALLOCATION;
    case 'performance':
      return empty ? { winners: [], losers: [], byCurrency: [] } : PERFORMANCE;
    case 'history': {
      const range = (url.searchParams.get('range') ?? '3M') as HistoryRange;
      const currency = url.searchParams.get('currency') ?? 'USD';
      const history = netWorthHistory(range, currency);
      return empty ? { ...history, points: [], firstActualDate: null, firstRebuiltDate: null } : history;
    }
    default:
      return empty ? EMPTY_SUMMARY : SUMMARY;
  }
}

/** POST /currency-convert { action: 'getRates' } */
export function exchangeRatesFixture(): unknown {
  return { success: true, data: FX_RATES, asOf: isoDaysAgo(1), source: 'db' };
}
