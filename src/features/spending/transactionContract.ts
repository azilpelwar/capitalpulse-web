/**
 * Contract for `/spending/transactions`: every transaction with how it counts
 * and why, the ones that need an answer, and saving an answer. Keep in sync
 * with the backend's `docs/UI_REDESIGN_API.md`.
 */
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
  /** Newest first. */
  transactions: SpendingTransactionItem[];
}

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

export interface Attention {
  currency: string;
  total: number;
  items: AttentionItem[];
}

export interface CountsAsRequest {
  transactionId: string;
  treatAs: TreatAs;
  /** 'all': everything from the same name, past and future. */
  applyTo: 'one' | 'all';
}
