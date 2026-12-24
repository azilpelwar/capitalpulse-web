export interface LastSync {
  status: string;
  finishedAt: string | null;
}

export interface AnalyticsSummary {
  totalValue?: number;
  totalInvested?: number;
  totalPnl?: number;
  returnPercentage?: number;
  dayChange?: number;
  dayChangePercentage?: number;
  holdingsCount?: number;
  currenciesCount?: number;
  brokersCount?: number;
  /** YYYY-MM-DD. Null when no priced holdings exist. */
  pricesAsOf?: string | null;
  pricesAsOfByMarket?: Record<string, string | null>;
  stalePriceCount?: number;
  /** YYYY-MM-DD */
  fxAsOf?: string | null;
  /** YYYY-MM-DD */
  lastSnapshotDate?: string | null;
  lastSync?: LastSync | null;
  /** Can these figures be trusted, and if not why. Absent from an older backend. */
  accuracy?: AccuracyChecks | null;
}

export type AccuracySeverity = 'high' | 'medium' | 'info';

/** One affected holding, account or connection. Money is always a number field, never part of a text. */
export interface AccuracyItem {
  label: string;
  source?: string;
  detail?: string;
  amount?: number | null;
  currency?: string | null;
  /** value_mismatch: the stored value and units x price. */
  stored?: number | null;
  computed?: number | null;
  /** account_total: what the institution reports and what the app adds up to. */
  reported?: number | null;
  counted?: number | null;
}

export interface AccuracyIssue {
  code: string;
  severity: AccuracySeverity;
  title: string;
  detail: string;
  count: number;
  /** In the summary's display currency. Null when no amount can be put on it. */
  amount: number | null;
  currency: string | null;
  items: AccuracyItem[];
}

export interface AccuracyChecks {
  status: 'ok' | 'attention' | 'unchecked';
  issues: AccuracyIssue[];
  /** Codes of checks that could not run. */
  notChecked: string[];
}
export interface CurrencySlice {
  currency: string;
  value: number;
  percentage?: number;
}
/** One currency's part of a broker or account-type slice, in that currency. */
export interface SliceCurrencyAmount {
  currency: string;
  value: number;
  holdingsCount?: number;
}
export interface BrokerSlice {
  broker: string;
  value: number;
  percentage?: number;
  /** Per-currency amounts. When present, each is converted at its own rate. */
  byCurrency?: SliceCurrencyAmount[];
}
export interface AccountTypeSlice {
  type: string;
  value: number;
  percentage?: number;
  /** Per-currency amounts. When present, each is converted at its own rate. */
  byCurrency?: SliceCurrencyAmount[];
}
export interface TopHolding {
  symbol: string;
  companyName?: string;
  value: number;
  pnl?: number;
  currency?: string;
  percentage?: number;
}
/** One chequing or savings account, balance in its own currency. */
export interface CashAccount {
  id: string;
  institution: string;
  accountName?: string | null;
  accountType: 'checking' | 'savings' | string;
  mask?: string | null;
  currency: string;
  balance: number;
  /** ISO time of the last balance sync. */
  asOf?: string | null;
}
/** Chequing/savings balances from linked banks. Not part of the holdings slices. */
export interface CashSection {
  accounts: CashAccount[];
  /** Native-currency totals (never summed across currencies). */
  byCurrency: { currency: string; value: number; accountsCount: number }[];
}
export interface Allocation {
  byCurrency?: CurrencySlice[];
  byBroker?: BrokerSlice[];
  byAccountType?: AccountTypeSlice[];
  topHoldings?: TopHolding[];
  cash?: CashSection;
}
export interface PerformanceRow {
  symbol: string;
  companyName?: string;
  pnl: number;
  pnlPercentage?: number;
  currentValue?: number;
  currency?: string;
}
export interface PerformanceByCurrency {
  currency: string;
  pnl: number;
  invested: number;
  value?: number;
  dayChange?: number;
  holdingsCount?: number;
}

export interface Performance {
  winners?: PerformanceRow[];
  losers?: PerformanceRow[];
  byCurrency?: PerformanceByCurrency[];
}
export interface AnalyticsBundle {
  allocation: Allocation;
  performance: Performance;
  summary: AnalyticsSummary;
}
export type AnalyticsAction = 'allocation' | 'performance' | 'summary';
export interface NetWorthPoint {
  time: string;
  value: number;
} // 'YYYY-MM-DD'

export type HistoryRange = '1M' | '3M' | '6M' | '1Y';

/**
 * actual: nightly snapshot. rebuilt: positions rebuilt from Plaid investment
 * transactions. estimated: today's holdings at that day's close.
 */
export type NetWorthPointSource = 'actual' | 'rebuilt' | 'estimated';

export interface NetWorthHistoryPoint {
  /** YYYY-MM-DD */
  date: string;
  value: number;
  estimated: boolean;
  /** Missing from servers older than the transactions import. */
  source?: NetWorthPointSource;
}

/** Server-converted net-worth history. Values already use each day's FX rate. */
export interface NetWorthHistory {
  currency: string;
  range: HistoryRange;
  points: NetWorthHistoryPoint[];
  firstActualDate: string | null;
  /** First day rebuilt from Plaid transactions; missing from older servers. */
  firstRebuiltDate?: string | null;
  /**
   * Today's total, the same number as the summary's investments total. Null
   * with no holdings; missing from servers older than the redesign API.
   */
  current?: { date: string; value: number } | null;
  method: string;
}
