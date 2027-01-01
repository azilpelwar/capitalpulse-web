/**
 * Spending dashboard contract. Keep in sync with the backend's spending contract.
 * All money values are in `SpendingSummary.currency` unless stated otherwise.
 */

/** Built-in categories. Users can add their own (`CustomCategory`, keys like 'c_car_parking'). */
export type SpendingCategory =
  | 'housing'
  | 'groceries'
  | 'dining'
  | 'transport'
  | 'vehicle'
  | 'shopping'
  | 'bills'
  | 'subscriptions'
  | 'loans'
  | 'childcare'
  | 'travel'
  | 'health'
  | 'entertainment'
  | 'home'
  | 'personal'
  | 'fees'
  | 'cash'
  | 'people'
  | 'other';

/** A built-in category or a custom category key. */
export type CategoryKey = SpendingCategory | (string & {});

export interface CustomCategory {
  /** 'c_' + slug, e.g. 'c_car_parking'. */
  key: string;
  label: string;
}

/** Where a row came from. Gmail = bank alert emails; statement = an imported CSV or PDF. */
export type SpendingSourceKind = 'plaid' | 'gmail' | 'statement' | 'shortcut';
export type SpendingSourceStatus = 'ok' | 'error' | 'login_required';

export interface SpendingSource {
  source: SpendingSourceKind;
  institution: string;
  lastSyncAt: string | null;
  status: SpendingSourceStatus;
}

export interface SpendingTotal {
  total: number;
  count: number;
}

export interface SpendingCategoryTotal {
  category: CategoryKey;
  total: number;
  count: number;
}

export interface SpendingCardTotal {
  cardId: string;
  label: string;
  institution: string;
  last4: string | null;
  total: number;
  count: number;
}

export interface SpendingDay {
  /** YYYY-MM-DD in `SpendingSummary.timezone`. */
  date: string;
  total: number;
}

export interface SpendingTransaction {
  id: string;
  date: string;
  merchant: string;
  /** > 0 is spend, < 0 is a refund. */
  amount: number;
  category: CategoryKey;
  cardLabel: string;
  pending: boolean;
  source: SpendingSourceKind;
}

export interface SpendingSummary {
  /** Primary currency of all totals, e.g. 'CAD'. */
  currency: string;
  /** ISO timestamp. */
  generatedAt: string;
  /** IANA tz used for "today"/"month", e.g. 'America/Toronto'. */
  timezone: string;
  lastTransactionAt: string | null;
  sources: SpendingSource[];
  today: SpendingTotal;
  /** Last 7 days including today. */
  week: SpendingTotal;
  month: SpendingTotal & { label: string; previousMonthToDateTotal: number | null };
  /** Month to date, sorted by total descending. */
  byCategory: SpendingCategoryTotal[];
  /** Month to date. */
  byCard: SpendingCardTotal[];
  /** Last 30 days, oldest first, zero-filled. */
  daily: SpendingDay[];
  /** Newest first, up to 20. */
  recent: SpendingTransaction[];
  /** Never added into the primary totals. */
  otherCurrencies: { currency: string; monthTotal: number }[];
  /** The user's own categories, for labels. Absent on older backends. */
  customCategories?: CustomCategory[];
  /**
   * Money in this month (salary, deposits, money from others). Transfers
   * between your own accounts and card payments are left out. Never offsets
   * spend. Absent on the kiosk / widget feed and on older backends.
   */
  moneyIn?: SpendingMoneyIn;
}

export interface SpendingMoneyIn {
  month: SpendingTotal;
  /** Newest first, up to 10, any currency. */
  recent: {
    id: string;
    date: string;
    description: string;
    /** Positive, in `currency`. */
    amount: number;
    currency: string;
    accountLabel: string;
    source: SpendingSourceKind;
  }[];
  otherCurrencies: { currency: string; monthTotal: number }[];
}

export interface MerchantCategoryRequest {
  merchant: string;
  category: CategoryKey;
}

export interface CategoryListResponse {
  builtIn: SpendingCategory[];
  custom: CustomCategory[];
}

export type CreateCategoryResponse = CustomCategory;

export interface DeleteCategoryResponse {
  deleted: true;
  moved: number;
}

export interface RecategorizeResponse {
  updated: number;
}

export interface MerchantCategoryResponse {
  updated: number;
}

export interface CreatedWidgetToken {
  id: string;
  /** Shown once only. */
  token: string;
  label: string;
  createdAt: string;
}

export interface WidgetTokenInfo {
  id: string;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface WidgetTokenListResponse {
  /** False while display links are switched off on the server. Absent on older backends. */
  enabled?: boolean;
  tokens: WidgetTokenInfo[];
}

export interface RevokeWidgetTokenResponse {
  revoked: true;
}

export interface SpendingLinkTokenResponse {
  link_token: string;
  expiration: string;
}

export interface SpendingSyncResponse {
  added: number;
  modified: number;
  removed: number;
}

/** Header that carries a widget token on the public widget endpoint. */
export const WIDGET_TOKEN_HEADER = 'X-Widget-Token';

/** Whether money to or from a payee counts as spending or income. */
export type TreatAs = 'count' | 'leave_out' | 'refund' | 'investment';

/** Payee name that stands for every payment to a person. */
export const ALL_PEOPLE = '*';

/** A payee whose money counts nowhere (GET /spending/categories). */
export interface LeftOutPayee {
  payee: string;
  direction: 'debit' | 'credit';
  /** What counting it makes it. */
  countAs: 'spending' | 'income' | 'refund';
  currency: string;
  count: number;
  total: number;
  /** YYYY-MM-DD */
  lastDate: string;
}

export interface LeftOut {
  payees: LeftOutPayee[];
  /** Whether payments to people count as spending unless marked otherwise. */
  countPeople: boolean;
}

export interface MatchSide {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  description: string;
  account: string;
  source: string;
}

/** Two transactions the app treats, or might treat, as one (GET /spending/matches). */
export interface SpendingMatch {
  type: 'duplicate' | 'dropped' | 'card_payment' | 'transfer';
  amount: number;
  currency: string;
  /** The one left out, or the money-out side. */
  a: MatchSide;
  /** null for an alert that never showed up on the account. */
  b: MatchSide | null;
}

export interface SpendingMatches {
  suggested: SpendingMatch[];
  matched: SpendingMatch[];
}

export type MatchDecision = 'same' | 'separate';
