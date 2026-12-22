/**
 * A large invented portfolio for the DEV preview: `?scenario=many` on the
 * Overview and Holdings previews. Everything here is generated from made-up
 * word lists; no name, symbol, amount or institution is real.
 *
 * It reproduces the conditions a small sample hides:
 *   - about 190 holdings with a long tail (a few large, most tiny)
 *   - the same security held in two or three accounts
 *   - raw machine keys where a label is expected (`cdsl`, `mutual_fund`,
 *     `information_technology`, a lower-case institution name)
 *   - holdings whose account has no account type (null), and hand-entered ones (`manual`)
 *   - holdings whose cost is not known (`costKnown: false`, null cost and gain)
 *   - long security and fund names, and scheme-code style symbols (`MF:<code>`,
 *     `BOND:<isin>`, `CUR:<currency>`, a bare ISIN) with the headline the API sends
 *     for them (`displaySymbol`, `symbolIsSynthetic`, `name`)
 *   - numbers that are wide on screen: fund units with three decimals in the
 *     tens of thousands, a six-digit price, a quantity in the millions
 *   - `priceKey` for the 30-day lines: one per security (shared across accounts),
 *     null for funds, bonds and cash (`sparklines.ts` builds the series)
 *   - holdings more than 10% below cost, in one account but not when merged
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
import { ALLOCATION, FX_RATES, netWorthHistory, SUMMARY } from '@/dev/fixtures/portfolio';

export const MANY_SCENARIO = 'many';

type ManyHolding = Omit<Holding, 'totalInvested' | 'averagePurchasePrice' | 'pnl'> & {
  totalInvested: number | null;
  averagePurchasePrice: number | null;
  pnl: number | null;
};

const round = (n: number) => Math.round(n * 100) / 100;
const toUsd = (amount: number, currency: string) => amount / (FX_RATES[currency] ?? 1);
const pick = <T,>(list: readonly T[], index: number): T => list[index % list.length] as T;

const FIRST = ['Amber', 'Birch', 'Cedar', 'Delta', 'Ember', 'Fjord', 'Garnet', 'Harbor', 'Indigo', 'Juniper', 'Kestrel', 'Lumen', 'Marlow', 'Nimbus', 'Orchid', 'Pallas', 'Quarry', 'Russet', 'Sable', 'Tundra', 'Umber', 'Vesper', 'Willow', 'Yarrow', 'Zephyr'];
const SECOND = ['Analytics', 'Biologics', 'Cement', 'Dynamics', 'Electricals', 'Foods', 'Gas Networks', 'Hydraulics', 'Infrastructure', 'Jewellers', 'Kilns', 'Logistics', 'Motors', 'Networks', 'Optics', 'Pharma', 'Refineries', 'Semiconductors', 'Textiles', 'Utilities'];
const FUND_STYLES = ['Flexi Cap', 'Large and Mid Cap', 'Small Cap Opportunities', 'Balanced Advantage', 'Corporate Bond', 'Index Tracker'];
/** Sector as the API might send it: some as raw keys, some as names, some missing. */
const SECTORS: readonly (string | null)[] = ['information_technology', 'Financials', 'consumer_discretionary', 'Industrials', null, 'health_care', 'Energy', 'utilities', null, 'Materials'];

interface Account {
  broker: string;
  institutionName?: string;
  accountName?: string;
  accountType: string | null;
  currency: string;
}

/** A statement import: no institution name (only a raw key), no account type. */
const STATEMENT: Account = { broker: 'cdsl', accountType: null, currency: 'INR' };
/** Funds, under an institution name written in lower case. */
const FUNDS: Account = { broker: 'cas', institutionName: 'mutual Funds', accountType: null, currency: 'INR' };
const FHSA: Account = { broker: 'plaid', institutionName: 'Maple Brokerage', accountName: 'Self-directed FHSA', accountType: 'fhsa', currency: 'USD' };
const RRSP: Account = { broker: 'plaid', institutionName: 'Maple Brokerage', accountName: 'RRSP', accountType: 'rrsp', currency: 'USD' };
const TFSA: Account = { broker: 'plaid', institutionName: 'Maple Brokerage', accountName: 'TFSA', accountType: 'tfsa', currency: 'USD' };
const DIRECT: Account = { broker: 'questrade', institutionName: 'Harbour Direct Investing', accountType: null, currency: 'CAD' };
const BY_HAND: Account = { broker: 'manual', accountType: 'manual', currency: 'CAD' };

let serial = 0;

interface MakeOptions {
  /** Price per unit; by default something between 20 and 500. */
  price?: number;
  /** Decimals of the quantity (fund units have three). */
  decimals?: number;
  /** False: the security is not linked to a price series (`priceKey: null`). */
  priced?: boolean;
}

/** One key per security, the same in every account that holds it (what the API calls `priceKey`). */
const priceKeys = new Map<string, string>();
function priceKeyOf(symbol: string, currency: string): string {
  const id = `${symbol}|${currency}`;
  const key = priceKeys.get(id) ?? `sec_${priceKeys.size + 1}`;
  priceKeys.set(id, key);
  return key;
}

/** The API's rule for `symbolIsSynthetic`: `<SCHEME>:<code>` or a bare ISIN. */
const isSynthetic = (symbol: string) => /^[A-Za-z0-9]+:.+$/.test(symbol) || /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(symbol);

/** The API's rule for `displaySymbol` of a synthetic symbol. */
function displaySymbolOf(symbol: string, name: string | null): string {
  if (!isSynthetic(symbol)) return symbol;
  if (!name) return symbol.includes(':') ? symbol.slice(symbol.indexOf(':') + 1) : symbol;
  const head = name.split(' - ')[0] ?? name;
  if (head.length <= 28) return head;
  const cut = head.slice(0, 29);
  return `${cut.slice(0, cut.lastIndexOf(' ')).trimEnd()}…`;
}

function make(
  account: Account,
  symbol: string,
  /** Null: no table holds a name for it. */
  companyName: string | null,
  value: number,
  /** Gain over cost in percent; null: the cost is not known. */
  gainPercent: number | null,
  assetType: string,
  options: MakeOptions = {},
): ManyHolding {
  serial += 1;
  const price = options.price ?? round(20 + noise(serial, 3) * 480);
  const scale = 10 ** (options.decimals ?? 2);
  const shares = Math.round((value / price) * scale) / scale;
  const currentValue = round(shares * price);
  const dayPercent = noise(serial, 5) < 0.2 ? null : round((noise(serial, 7) - 0.47) * 6);
  const cost = gainPercent == null ? null : round(currentValue / (1 + gainPercent / 100));
  const synthetic = isSynthetic(symbol);
  // Funds, bonds and cash have no daily price history; neither has anything marked `priced: false`.
  const priced = options.priced ?? !symbol.includes(':');
  return {
    symbol,
    companyName: companyName ?? undefined,
    name: companyName,
    displaySymbol: displaySymbolOf(symbol, companyName),
    symbolIsSynthetic: synthetic,
    securityKey: `${symbol}|${account.currency}`,
    priceKey: priced ? priceKeyOf(symbol, account.currency) : null,
    logoUrl: null,
    shares,
    currentPrice: price,
    currency: account.currency,
    currentValue,
    broker: account.broker,
    institutionName: account.institutionName,
    accountName: account.accountName,
    accountType: account.accountType,
    assetType,
    sector: assetType === 'stock' ? pick(SECTORS, serial) : null,
    dayChange: dayPercent == null ? null : round(currentValue - currentValue / (1 + dayPercent / 100)),
    dayChangePercent: dayPercent,
    costKnown: cost != null,
    totalInvested: cost,
    averagePurchasePrice: cost == null ? null : round(cost / shares),
    pnl: cost == null ? null : round(currentValue - cost),
    pnlPercent: cost == null || cost <= 0 ? null : round(((currentValue - cost) / cost) * 100),
  };
}

/** Value of the i-th holding of a long tail that starts at `top`. */
const tail = (top: number, index: number) => round(top / Math.pow(index + 1, 0.85));
/** Gain between about -28% and +60%, the same on every load. */
const gainOf = (index: number) => round((noise(index, 11) - 0.32) * 88);

function build(): ManyHolding[] {
  const list: ManyHolding[] = [];

  // Funds: scheme-code symbols, long names. Two are large; a few have no cost on record.
  for (let i = 0; i < 24; i += 1) {
    const name = `${pick(FIRST, i * 3)} ${pick(FUND_STYLES, i)} Fund - Direct Plan - Growth Option`;
    const unknownCost = i % 6 === 4;
    // Net asset values with three-decimal units: quantities such as 18,203.417.
    const nav = round(18 + noise(i, 29) * 160);
    list.push(
      make(FUNDS, `MF:${700100 + i * 37}`, name, tail(2_400_000, i * 2), unknownCost ? null : gainOf(i), 'mutual_fund', {
        price: nav,
        decimals: 3,
      }),
    );
  }

  // Stocks from a statement import: the long tail.
  for (let i = 0; i < 112; i += 1) {
    const first = pick(FIRST, i);
    const second = pick(SECOND, i * 7 + Math.floor(i / FIRST.length));
    const symbol = `${first.slice(0, 5)}${second.replace(/\s/g, '').slice(0, 4)}`.toUpperCase() + (i % 4 === 0 ? '.XN' : '');
    const unknownCost = i % 19 === 7;
    list.push(make(STATEMENT, symbol, `${first} ${second} Limited`, tail(520_000, i + 1), unknownCost ? null : gainOf(i + 40), 'stock'));
  }

  // Numbers that are wide on screen, and the other internal-code symbols.
  list.push(make(STATEMENT, 'ZENTYRE.XN', 'Zenith Tyre and Rubber Company Limited', 385_351.65, gainOf(501), 'stock', { price: 128_450.55 }));
  list.push(make(STATEMENT, 'PENNYINFRA', 'Pennant Infrastructure Developers Limited', 2_312_500, gainOf(502), 'stock', { price: 1.85, decimals: 0 }));
  // A share the statement names only by ISIN: with a name (linked to prices) and without one (not linked).
  list.push(make(STATEMENT, 'XX000A1B2C34', 'Larkspur Speciality Chemicals Limited - Equity Shares', 96_400, null, 'stock'));
  list.push(make(STATEMENT, 'XX000Z9Y8X76', null, 41_250, null, 'stock', { priced: false }));
  list.push(make(STATEMENT, 'BOND:XX000B0ND071', 'Harbourline Infrastructure 7.4% 2031 - Series II Tax Free Bond', 250_000, null, 'bond', { price: 1_000, decimals: 0 }));
  list.push(make(FHSA, 'CUR:USD', 'US Dollar', 1_250.5, null, 'cash', { price: 1 }));

  // Brokerage accounts: the same funds and stocks in up to three accounts.
  const shared: readonly [string, string, string][] = [
    ['QTMX', 'Quantum Broad Market Index ETF', 'etf'],
    ['GLDN', 'Golden Gate Growth ETF', 'etf'],
    ['NWT', 'Northwind Technologies', 'stock'],
    ['SMTI', 'Summit Industrials', 'stock'],
    ['CSH', 'Cascade Health Group', 'stock'],
    ['HLXN', 'Helix Nanosystems', 'stock'],
    ['PRSM', 'Prism Semiconductor Holdings', 'stock'],
    ['ORBT', 'Orbit Streaming and Media Corporation', 'stock'],
    ['TDLN', 'Tideline Short Term Treasury ETF', 'etf'],
    ['VRDN', 'Viridian Electric Vehicles', 'stock'],
    ['BLCR', 'Bluecrest Cloud Software', 'stock'],
    ['ARGT', 'Argent Payments', 'stock'],
    ['KLMR', 'Kilmer Aerospace', 'stock'],
  ];
  shared.forEach(([symbol, name, type], i) => {
    // Down more than 10% in one account only, so merged and per-account counts differ.
    list.push(make(FHSA, symbol, name, tail(9_000, i), i === 2 ? -18 : gainOf(i + 200), type));
    list.push(make(RRSP, symbol, name, tail(7_000, i), i === 2 ? 22 : gainOf(i + 230), type));
    list.push(make(TFSA, symbol, name, tail(2_200, i), gainOf(i + 260), type));
  });
  for (let i = 0; i < 4; i += 1) {
    list.push(make(FHSA, `FH${pick(FIRST, i + 9).slice(0, 3).toUpperCase()}`, `${pick(FIRST, i + 9)} ${pick(SECOND, i + 4)} Inc`, tail(1_800, i), gainOf(i + 300), 'stock'));
  }

  // A direct broker connection (no account type), and holdings typed in by hand.
  const direct: readonly [string, string][] = [
    ['HDMM.TO', 'Harbour Money Market ETF'],
    ['BRB.TO', 'Borealis Bank'],
    ['MLE.TO', 'Meridian Light & Energy'],
    ['ERT.UN', 'Evergreen Real Estate Trust Units'],
  ];
  direct.forEach(([symbol, name], i) => list.push(make(DIRECT, symbol, name, tail(22_000, i * 3), gainOf(i + 330), i === 0 ? 'etf' : 'stock')));
  list.push(make(BY_HAND, 'PRIVCO', 'Shares in a private company, entered by hand', 6_500, null, 'stock'));
  list.push(make(BY_HAND, 'GOLDBAR', 'Gold bar 50 g', 5_200, 14, 'commodity'));

  return list;
}

export const MANY_HOLDINGS: ManyHolding[] = build();

const usd = (h: ManyHolding) => toUsd(h.currentValue ?? 0, h.currency);
const sum = (list: readonly number[]) => list.reduce((total, n) => total + n, 0);

function groups<K>(key: (h: ManyHolding) => K): [K, ManyHolding[]][] {
  const map = new Map<K, ManyHolding[]>();
  for (const h of MANY_HOLDINGS) map.set(key(h), [...(map.get(key(h)) ?? []), h]);
  return [...map.entries()];
}

function byCurrencyOf(list: readonly ManyHolding[]) {
  return [...new Set(list.map((h) => h.currency))].map((currency) => {
    const own = list.filter((h) => h.currency === currency);
    return { currency, value: round(sum(own.map((h) => h.currentValue ?? 0))), holdingsCount: own.length };
  });
}

const totalUsd = sum(MANY_HOLDINGS.map(usd));
const withCost = MANY_HOLDINGS.filter((h) => h.totalInvested != null);
const investedUsd = sum(withCost.map((h) => toUsd(h.totalInvested ?? 0, h.currency)));
const pnlUsd = sum(withCost.map((h) => toUsd(h.pnl ?? 0, h.currency)));
const dayUsd = sum(MANY_HOLDINGS.map((h) => toUsd(h.dayChange ?? 0, h.currency)));
const share = (list: readonly ManyHolding[]) => round((sum(list.map(usd)) / totalUsd) * 100);

const MANY_SUMMARY: AnalyticsSummary = {
  ...SUMMARY,
  totalValue: round(totalUsd),
  totalInvested: round(investedUsd),
  totalPnl: round(pnlUsd),
  returnPercentage: round((pnlUsd / investedUsd) * 100),
  dayChange: round(dayUsd),
  dayChangePercentage: round((dayUsd / (totalUsd - dayUsd)) * 100),
  holdingsCount: MANY_HOLDINGS.length,
  currenciesCount: new Set(MANY_HOLDINGS.map((h) => h.currency)).size,
  brokersCount: new Set(MANY_HOLDINGS.map((h) => h.institutionName ?? h.broker)).size,
  pricesAsOf: isoDaysAgo(3),
  stalePriceCount: 6,
  lastSync: { status: 'success', finishedAt: isoTimeAgo(9) },
};

const MANY_ALLOCATION: Allocation = {
  byCurrency: groups((h) => h.currency).map(([currency, list]) => ({
    currency,
    value: round(sum(list.map((h) => h.currentValue ?? 0))),
    percentage: share(list),
  })),
  // Raw keys, as the API sends them when it has no institution name.
  byBroker: groups((h) => h.institutionName ?? h.broker ?? 'other').map(([broker, list]) => ({
    broker,
    value: round(sum(list.map(usd))),
    percentage: share(list),
    byCurrency: byCurrencyOf(list),
  })),
  // Null: the account's type is not on record.
  byAccountType: groups((h) => h.accountType ?? null).map(([type, list]) => ({
    type: type as string,
    value: round(sum(list.map(usd))),
    percentage: share(list),
    byCurrency: byCurrencyOf(list),
  })),
  topHoldings: [...MANY_HOLDINGS]
    .sort((a, b) => usd(b) - usd(a))
    .slice(0, 5)
    .map((h) => ({
      symbol: h.symbol,
      companyName: h.companyName,
      value: h.currentValue ?? 0,
      pnl: h.pnl ?? undefined,
      currency: h.currency,
      percentage: round((usd(h) / totalUsd) * 100),
    })),
  cash: ALLOCATION.cash,
};

const percentOf = (h: ManyHolding) => round(((h.pnl ?? 0) / (h.totalInvested || 1)) * 100);
const performanceRow = (h: ManyHolding) => ({
  symbol: h.symbol,
  companyName: h.companyName,
  pnl: h.pnl ?? 0,
  pnlPercentage: percentOf(h),
  currentValue: h.currentValue ?? 0,
  currency: h.currency,
});

const MANY_PERFORMANCE: Performance = {
  winners: withCost.filter((h) => (h.pnl ?? 0) > 0).sort((a, b) => percentOf(b) - percentOf(a)).slice(0, 5).map(performanceRow),
  losers: withCost.filter((h) => (h.pnl ?? 0) < 0).sort((a, b) => percentOf(a) - percentOf(b)).slice(0, 5).map(performanceRow),
  byCurrency: groups((h) => h.currency).map(([currency, list]) => ({
    currency,
    pnl: round(sum(list.map((h) => h.pnl ?? 0))),
    invested: round(sum(list.map((h) => h.totalInvested ?? 0))),
    value: round(sum(list.map((h) => h.currentValue ?? 0))),
    dayChange: round(sum(list.map((h) => h.dayChange ?? 0))),
    holdingsCount: list.length,
  })),
};

/** GET /portfolio?scenario=many */
export function manyPortfolioFixture(): PortfolioResponse {
  // The nullable cost fields are what the API sends; the shared `Holding` type predates them.
  return { success: true, data: MANY_HOLDINGS as unknown as Holding[], timestamp: new Date().toISOString() };
}

/** GET /analytics?action=...&scenario=many */
export function manyAnalyticsFixture({ url }: FixtureRequest): unknown {
  switch (url.searchParams.get('action')) {
    case 'allocation':
      return MANY_ALLOCATION;
    case 'performance':
      return MANY_PERFORMANCE;
    case 'history': {
      const range = (url.searchParams.get('range') ?? '3M') as HistoryRange;
      const base: NetWorthHistory = netWorthHistory(range, url.searchParams.get('currency') ?? 'USD');
      // The sample curve, scaled so it ends at this portfolio's total.
      const scale = totalUsd / (SUMMARY.totalValue || 1);
      const points = base.points.map((point) => ({ ...point, value: round(point.value * scale) }));
      const last = points[points.length - 1];
      return { ...base, points, current: last ? { date: last.date, value: last.value } : null };
    }
    default:
      return MANY_SUMMARY;
  }
}
