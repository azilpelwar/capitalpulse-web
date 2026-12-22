import type { CurrencyAmounts, CurrencyCode } from '@/types/currency';

export interface Holding {
  symbol: string;
  companyName?: string;
  /** Company logo (our S3 copy), set by the backend's nightly logos job. */
  logoUrl?: string | null;
  /** Read by ChatInterface + PortfolioPage search; NOT confirmed in API (BUG-04, BUG-06). */
  name?: string;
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
  /** Account type as a lower snake case key ("tfsa"); null when not on record, "manual" when typed in by hand. */
  accountType?: string | null;
  broker?: string;
  institutionName?: string;
  /** Account inside the institution ("TFSA"); the API sends it for linked accounts. */
  accountName?: string;
  assetType?: string;
  /** Sector label. Shown, filtered and grouped on only when the API sends it. */
  sector?: string | null;
  /** Today's change of the whole position, in the holding's currency. Null: not known. */
  dayChange?: number | null;
  dayChangePercent?: number | null;
  notes?: string;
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
