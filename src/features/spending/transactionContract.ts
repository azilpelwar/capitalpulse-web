/**
 * Contract for `/spending/transactions`: every transaction with how it counts
 * and why, the ones that need an answer, and saving an answer. Keep in sync
 * with the backend's `docs/UI_REDESIGN_API.md`.
 */
import type { Cadence } from '@/features/spending/periodContract';
import type { SpendingSourceKind, TreatAs } from '@/features/spending/contract';

export type CountsAs = 'spending' | 'refund' | 'income' | 'transfer' | 'investment' | 'unsure';

export const TRANSACTION_TYPES = ['all', 'spending', 'income', 'transfer', 'investment', 'unsure'] as const;
/** 'spending' also lists refunds: they are part of the same total. */
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export interface SpendingTransactionItem {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  merchant: string;
  /** The bank's own text. */
  description: string;
  /** Always positive; `direction` says which way it went. */
  amount: number;
  currency: string;
  /** Set when `amount` was converted. */
  original?: { amount: number; currency: string };
  direction: 'out' | 'in';
  countsAs: CountsAs;
  /** Why; a value this build does not know gets the general sentence. */
  reason: string;
  category: string;
  cardId: string;
  cardLabel: string;
  pending: boolean;
  source: SpendingSourceKind;
  /** The other half of a match. */
  pairedWith: { id: string; cardLabel: string | null } | null;
  /** False: the name could be anybody, so an answer covers this one only. */
  namesPayee: boolean;
}

export interface TransactionList {
  currency: string;
  page: number;
  pageSize: number;
  total: number;
  /** Per type, with every other filter applied. */
  counts: Record<TransactionType, number>;
  totals: { spending: number; income: number };
  /** Rows with no exchange rate: listed, but not in `totals`. */
  unconverted: number;
  accounts: { id: string; label: string }[];
  /** What totals can be shown in; absent on an older backend. */
  currencies?: string[];
  /** Categories in this list, whatever category it is narrowed to. */
  categories?: string[];
  /** In the order asked for; newest first by default. */
  transactions: SpendingTransactionItem[];
}

export const SORTS = ['date', 'amount', 'name', 'category', 'account'] as const;
export type TransactionSort = (typeof SORTS)[number];
export type SortDirection = 'asc' | 'desc';

export interface TransactionQuery {
  from?: string;
  to?: string;
  q?: string;
  type?: TransactionType;
  category?: string;
  /** Account ids left out. */
  exclude?: readonly string[];
  merchant?: string;
  ids?: readonly string[];
  sort?: TransactionSort;
  direction?: SortDirection;
  page?: number;
  pageSize?: number;
}

/** One question: a payee, or one transaction that names nobody. */
export interface AttentionItem {
  /** What an answer is sent about. */
  transactionId: string;
  merchant: string;
  description: string;
  direction: 'out' | 'in';
  reason: string;
  count: number;
  /** Sum of the group, positive, in `currency`. */
  amount: number;
  currency: string;
  original?: { amount: number; currency: string };
  firstDate: string;
  lastDate: string;
  cardLabel: string;
  namesPayee: boolean;
}

/** A payment that repeats, under a category that says nothing about what it is for. */
export interface UnnamedPayment {
  /** What an answer (a category for the whole name) is sent for. */
  transactionId: string;
  merchantKey: string;
  merchant: string;
  cadence: Cadence;
  typicalAmount: number;
  currency: string;
  count: number;
  total: number;
  firstDate: string;
  lastDate: string;
  cardLabel: string;
  category: string;
}

export interface Attention {
  currency: string;
  total: number;
  items: AttentionItem[];
  /** Absent on an older backend. */
  repeating?: UnnamedPayment[];
}

export interface CountsAsRequest {
  transactionId: string;
  treatAs: TreatAs;
  /** 'all': everything from the same name, past and future. */
  applyTo: 'one' | 'all';
}

/** The most transactions one change can pick. */
export const MAX_BULK = 10_000;

/** One change for many transactions: a category, how they count, or both. */
export interface BulkRequest {
  ids: string[];
  category?: string;
  treatAs?: TreatAs;
  /** 'all': also everything else from the same names, past and future. */
  applyTo: 'one' | 'all';
}

export interface BulkResult {
  changed: number;
  /** Others changed because they carry the same names. */
  alsoChanged: number;
  /** Matched with another account, or not spending and so without a category. */
  skipped: number;
  /** Sent back as it is to undo the change. */
  undo: unknown;
}
