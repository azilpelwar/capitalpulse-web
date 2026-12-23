import type { CurrencyAmounts, CurrencyCode } from '@/types/currency';

/** A public page about one security (a quote site). */
export interface QuoteLink {
  id: string;
  /** The site's name, as the button says it. */
  label: string;
  url: string;
}

export interface Holding {
  symbol: string;
  companyName?: string;
  /** Company logo (our S3 copy), set by the backend's nightly logos job. */
  logoUrl?: string | null;
  /** Read by ChatInterface + PortfolioPage search; NOT confirmed in API (BUG-04, BUG-06). */
  name?: string | null;
  shares: number;
  averagePurchasePrice: number;
  currentPrice?: number;
  currency: string;
  /** Assumed always present; code that defends against absence keeps its fallbacks. */
  totalInvested: number;
  currentValue?: number;
  pnl?: number;
  /**
   * False when the API does not know what was paid: it then sends the cost and
   * gain fields as null. Missing (older servers) means known.
   */
  costKnown?: boolean;
  /** For a holding read from a statement: the statement's date (YYYY-MM-DD). Later trades are not in it. Newer servers only. */
  statementDate?: string | null;
  /** True when a newer statement leaves this holding out and nothing shows it was sold. It is still counted. */
  unconfirmed?: boolean;
  /** Account type as a lower snake case key ("tfsa"); null when not on record, "manual" when typed in by hand. */
  accountType?: string | null;
  /** What to show as the headline: the ticker, or a fund's name when `symbol` is an internal code. Newer servers only. */
  displaySymbol?: string;
  /** True when `symbol` is an internal code ("MF:<code>", a bare ISIN), not a ticker. Newer servers only. */
  symbolIsSynthetic?: boolean;
  /** Gain over cost in percent; null when the cost is unknown. Newer servers only. */
  pnlPercent?: number | null;
  /** Key into `GET /portfolio/sparklines`; null when the holding has no daily price history. */
  priceKey?: string | null;
  /** The same for one security in every account. */
  securityKey?: string;
  /**
   * Public pages for this security, ready to open, the main one first. The
   * server builds them and leaves out any site that has no page for it; empty
   * for funds and bonds. Missing on older servers.
   */
  quoteLinks?: QuoteLink[];
  broker?: string;
  institutionName?: string;
  /** Account inside the institution ("TFSA"); the API sends it for linked accounts. */
  accountName?: string;
  assetType?: string;
  /** When the holding was last written (a sync for a linked account, an edit for one typed in). ISO time. */
  lastUpdated?: string | null;
  /** Sector label. Shown, filtered and grouped on only when the API sends it. */
  sector?: string | null;
  /** Sector the user set for a holding no sector list covers (PUT { sector }). */
  sectorChoice?: string | null;
  /** Today's change of the whole position, in the holding's currency. Null: not known. */
  dayChange?: number | null;
  dayChangePercent?: number | null;
  notes?: string;
}

/** `GET /portfolio/sparklines`: the stored daily closes of each security the user holds. */
export interface SparklineSeries {
  currency: string;
  /** Oldest first. Only trading days have a point. */
  points: { date: string; close: number }[];
}

export type SparklineUnavailableReason = 'no_security' | 'no_prices';

export interface SparklinesResponse {
  days: number;
  /** `week`: the last close of each week (windows over 90 days). Missing on older servers. */
  interval?: 'day' | 'week';
  series: Record<string, SparklineSeries>;
  unavailable: Record<string, SparklineUnavailableReason>;
}

export interface PortfolioResponse {
  success: boolean;
  data: Holding[];
  timestamp?: string;
}

export interface HoldingInput {
  symbol: string;
  /** Accepted by portfolio-api create/update (company_name). */
  companyName?: string;
  shares: number;
  averagePurchasePrice: number;
  currency: CurrencyCode;
  broker: string;
  totalInvested: number;
  notes?: string;
}

export interface PortfolioPerformance {
  dailyChange: CurrencyAmounts;
  weeklyChange: CurrencyAmounts;
}

export interface PortfolioData {
  holdings: Holding[];
  totalValue: CurrencyAmounts;
  performance: PortfolioPerformance;
  lastUpdated: string;
}

export type AssetTypeFilter = 'All' | 'Stocks' | 'ETFs' | 'Bonds' | 'Crypto';
export type HoldingsSortKey =
  | 'value-desc'
  | 'value-asc'
  | 'symbol-asc'
  | 'symbol-desc'
  | 'gain-desc'
  | 'gain-asc'
  | 'shares-asc'
  | 'shares-desc'
  | 'avg-price-asc'
  | 'avg-price-desc';
export interface HoldingsFilterState {
  search: string;
  assetType: AssetTypeFilter;
  currency: 'All' | CurrencyCode;
  sortBy: HoldingsSortKey;
}

export interface PortfolioOption {
  id: number;
  name: string;
  isDefault?: boolean;
}
