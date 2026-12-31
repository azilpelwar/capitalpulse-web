/**
 * Contract for the redesign spending endpoints: `GET /spending/period`,
 * `GET /spending/recurring`, `POST /spending/recurring/cancel-plan`.
 * Keep in sync with the backend's `docs/UI_REDESIGN_API.md`.
 *
 * Categories, cadences and flag kinds are open strings here on purpose: a
 * value the backend adds later must render with no web change.
 */
import type { SpendingSourceKind } from '@/features/spending/contract';

export const PERIOD_PRESETS = [
  'this_month',
  'last_month',
  'last_30_days',
  'last_90_days',
  'year_to_date',
  'custom',
] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

/** What the user picked in the date range control. */
export type PeriodSelection =
  | { preset: Exclude<PeriodPreset, 'custom'> }
  | { preset: 'custom'; from: string; to: string };

/** Inclusive calendar range, `YYYY-MM-DD`. */
export interface DateRange {
  from: string;
  to: string;
  days: number;
}

export interface PeriodTotals {
  /** Purchases minus refunds. */
  spend: number;
  count: number;
  /** Refunds inside `spend`, as a positive number. */
  refunds: number;
  moneyIn: number;
  moneyInCount: number;
}

export interface PeriodCategoryTotal {
  category: string;
  total: number;
  count: number;
  /** 0: nothing spent there before. null: no previous period to compare with. */
  previousTotal: number | null;
}

export interface PeriodMerchantTotal {
  merchantKey: string;
  merchant: string;
  category: string;
  total: number;
  count: number;
  previousTotal: number | null;
  /** Not in the contract today; shown when a later backend sends it. */
  logoUrl?: string | null;
}

export interface PeriodTransaction {
  id: string;
  date: string;
  merchant: string;
  merchantKey: string;
  /** > 0 spend, < 0 refund. */
  amount: number;
  category: string;
  cardId: string;
  cardLabel: string;
  pending: boolean;
  source: SpendingSourceKind;
  logoUrl?: string | null;
}

export interface PeriodMoneyInRow {
  id: string;
  date: string;
  description: string;
  amount: number;
  accountLabel: string;
  source: SpendingSourceKind;
}

export interface CustomCategoryLabel {
  key: string;
  label: string;
}

export interface SpendingPeriod {
  currency: string;
  generatedAt: string;
  timezone: string;
  preset: PeriodPreset;
  period: DateRange;
  /** null: compare=none. coverage 'none': every previous* value is null. */
  previous: (DateRange & { coverage: 'full' | 'partial' | 'none' }) | null;
  totals: PeriodTotals;
  previousTotals: PeriodTotals | null;
  /** One entry per day of `period`, zeros included. */
  daily: { date: string; total: number }[];
  /** One entry per day of `previous`; compare by index with `daily`. */
  previousDaily: { date: string; total: number }[] | null;
  byCategory: PeriodCategoryTotal[];
  byMerchant: PeriodMerchantTotal[];
  /** Newest first, at most 2000. */
  transactions: PeriodTransaction[];
  transactionsTruncated: boolean;
  /** What each category is made of, from every purchase of the range. Absent on an older backend. */
  insideCategory?: { category: string; merchantKey: string; merchant: string; total: number; count: number }[];
  moneyIn: PeriodMoneyInRow[];
  /** What has no exchange rate, so it is in no total. */
  otherCurrencies: { currency: string; spend: number; previousSpend: number | null; moneyIn: number; previousMoneyIn?: number | null }[];
  /** What `totals` includes that was converted at its own day's rate. Absent on an older backend. */
  converted?: { currency: string; spend: number; spendConverted: number; moneyIn: number; moneyInConverted: number }[];
  customCategories: CustomCategoryLabel[];
}

/** Days of the range that no statement of an account covers. */
export interface StatementHole {
  accountId: string;
  label: string;
  /** 'gap' between two statements, 'before_first', 'after_last'. */
  kind: string;
  from: string;
  to: string;
  /** The account stopped long before the others: likely no longer used. */
  dormant?: boolean;
}

export interface InvestmentReview {
  currency: string;
  start: { date: string; value: number } | null;
  end: { date: string; value: number } | null;
  change: number | null;
  bought: number;
  sold: number;
  /** Dividends and interest. */
  income: number;
  /** Prices and exchange rates; null when it can't be told apart from trades. */
  priceChange: number | null;
  /** Change of the cash held at brokers. */
  cashChange: number;
  /** Holdings whose past trades or prices aren't known. */
  unknownSources: string[];
  missingRates: string[];
}

export interface LargestPurchase {
  id: string;
  date: string;
  merchant: string;
  merchantKey: string;
  amount: number;
  original?: { amount: number; currency: string };
  category: string;
  cardLabel: string;
}

/** `GET /spending/review`: what the Overview shows beside the period. */
export interface SpendingReview {
  from: string;
  to: string;
  currency: string;
  invested: number;
  investedCount: number;
  /** Largest first. */
  largest: LargestPurchase[];
  /** Largest first; adds up to the income of the period. */
  incomeSources: { key: string; name: string; total: number; count: number }[];
  investments: InvestmentReview | null;
  missingStatements: StatementHole[];
  compareComplete: boolean;
}

/** 'weekly' | 'monthly' | 'quarterly' | 'yearly' today. */
export type Cadence = string;

export interface RecurringCharge {
  id: string;
  date: string;
  amount: number;
  pending: boolean;
}

export interface RecurringSeries {
  /** 'rec_' + 16 hex. Stable across new charges and price changes. */
  id: string;
  merchantKey: string;
  merchant: string;
  category: string;
  currency: string;
  cadence: Cadence;
  amountType: 'fixed' | 'variable';
  typicalAmount: number;
  monthlyEquivalent: number;
  yearlyCost: number;
  firstChargeDate: string;
  chargeCount: number;
  lastCharge: { id: string; date: string; amount: number };
  expectedNextDate: string;
  status: 'active' | 'lapsed';
  cardLabel: string;
  /** Newest first, at most 6. */
  recentCharges: RecurringCharge[];
  plannedCancel: { plannedAt: string } | null;
  logoUrl?: string | null;
}

export interface UpcomingCharge {
  seriesId: string;
  merchant: string;
  category: string;
  cadence: Cadence;
  expectedDate: string;
  /** 0 = today. */
  daysUntil: number;
  amount: number;
  currency: string;
  plannedCancel: boolean;
}

/**
 * A fact the backend noticed. `kind` is one of the known rule kinds today
 * (`price_increase`, `bill_above_usual`, `duplicate_charge`, `renewal_due`,
 * `fx_fee`, `category_high`, `new_recurring`, `charged_after_cancel_plan`);
 * a kind added later still renders, with a generic sentence.
 */
export interface InsightFlag {
  id: string;
  kind: string;
  date: string;
  currency: string;
  seriesId: string | null;
  merchantKey: string | null;
  merchant: string | null;
  category: string | null;
  /** Shape depends on `kind`; read defensively (see spendingInsights). */
  facts: Record<string, unknown>;
  dismissed: boolean;
}

export interface SavingsSummary {
  currency: string;
  yearly: number;
  oneOff: number;
  plannedCancelYearly: number;
  flaggedSeries: number;
  otherCurrencies: { currency: string; yearly: number; oneOff: number; plannedCancelYearly: number }[];
}

export interface RecurringResponse {
  currency: string;
  generatedAt: string;
  timezone: string;
  since: string;
  recurring: RecurringSeries[];
  upcoming: UpcomingCharge[];
  flags: InsightFlag[];
  savings: SavingsSummary;
  /**
   * Series the user marked "Not a subscription", already left out of
   * `recurring`, `upcoming`, `flags` and `savings` by the server. Absent from
   * a backend that does not filter them (the page then filters them itself).
   */
  hidden?: RecurringSeries[];
  muted: string[];
  customCategories: CustomCategoryLabel[];
}

export interface CancelPlanRequest {
  seriesId: string;
  planned: boolean;
}

export interface CancelPlanResponse {
  seriesId: string;
  plannedCancel: { plannedAt: string } | null;
}

/** `GET /spending/monthly`: spend per month and category, with the monthly average. */
export interface SpendingMonthly {
  currency: string;
  generatedAt: string;
  timezone: string;
  /** 'YYYY-MM', oldest first. The last entry is the current, unfinished month. */
  months: string[];
  /** How many finished months the averages cover. 0: every average is null. */
  averagedMonths: number;
  totals: number[];
  /** Money in per month, same order as `months`. Absent on an older backend. */
  income?: number[];
  monthlyAverage: number | null;
  categories: {
    category: string;
    /** Same order as `months`, zeros included. */
    totals: number[];
    counts: number[];
    monthlyAverage: number | null;
  }[];
  customCategories: CustomCategoryLabel[];
}
