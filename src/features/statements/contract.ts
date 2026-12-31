/**
 * Statement import batches. Keep in sync with the backend
 * (src/agent/spending/imports.ts, src/agent/handlers/spendingStatements.ts).
 */
import type { StatementRow } from '@/features/gmail/contract';

/** How a kind of account is counted. Kinds are data; treatments are fixed. */
export type Treatment = 'bank' | 'card' | 'credit_line' | 'loan' | 'investment' | 'none';

export interface AccountKind {
  kind: string;
  label: string;
  treatment: Treatment;
}

/** One account found in a CSV, as the browser reports it. */
export interface DetectedAccountInput {
  bankName: string | null;
  /** Set only when the file format settles it. */
  kind: string | null;
  kindStated: boolean;
  /** The file's own words for the account; the server works out the kind from them. */
  kindText: string | null;
  last4: string | null;
  currency: string | null;
  rows: StatementRow[];
}

export interface StatementGap {
  from: string;
  to: string;
}

export type ImportStatus = 'draft' | 'previewing' | 'ready' | 'applying' | 'applied' | 'undone';

export interface ImportAccount {
  key: string;
  partIds: string[];
  files: number;
  bankName: string | null;
  last4: string | null;
  currency: string | null;
  kind: string | null;
  kindSource: string | null;
  kindSuggestion: string | null;
  treatment: Treatment | null;
  rows: number;
  from: string;
  to: string;
  gaps: StatementGap[];
  balance: { match: number; mismatch: number; unknown: number };
  /** Files that did not add up, oldest first: printed closing balance minus the one the rows give. Absent from an older server. */
  unbalanced?: Array<{ fileName: string; from: string; to: string; difference: number | null }>;
  targetAccountId: string | null;
  skipped: boolean;
  needs: Array<'kind' | 'bank' | 'currency'>;
  outcome: 'import' | 'held' | 'skipped' | 'loan' | 'investment' | 'none';
}

export interface ImportFile {
  id: string;
  fileName: string;
  format: 'csv' | 'pdf';
  status: 'queued' | 'reading' | 'read' | 'error';
  errorCode: string | null;
  /** Set on a queued PDF that waits for a usage limit to reset (absent on an older backend). */
  pausedUntil?: string | null;
  accounts: number;
  rows: number;
}

export interface Tally {
  count: number;
  amount: number;
}

export interface AccountOutcome {
  key: string;
  accountId: string;
  created: boolean;
  rows: number;
  added: number;
  known: number;
  spending: Tally;
  refunds: Tally;
  income: Tally;
  movedOut: Tally;
  movedIn: Tally;
  paired: number;
}

export interface ImportOutcome {
  accounts: AccountOutcome[];
  added: number;
  known: number;
  from: string | null;
  to: string | null;
}

export interface StatementImport {
  id: string;
  status: ImportStatus;
  createdAt: string;
  appliedAt: string | null;
  undoneAt: string | null;
  errorCode: string | null;
  files: ImportFile[];
  accounts: ImportAccount[];
  reading: number;
  /** Files waiting for a usage limit to reset; they are not being read. */
  paused?: number;
  questions: number;
  preview: ImportOutcome | null;
  result: ImportOutcome | null;
}

export interface ImportSummary {
  id: string;
  status: ImportStatus;
  createdAt: string;
  appliedAt: string | null;
  files: string[];
  added: number;
  known: number;
  accounts: number;
  questions: number;
}

export interface AccountCoverage {
  accountId: string;
  from: string;
  to: string;
  periods: Array<{ from: string; to: string; printed?: boolean }>;
  gaps: StatementGap[];
  files: number;
}

export interface AccountAnswer {
  kind?: string;
  bankName?: string;
  last4?: string | null;
  currency?: string;
  targetAccountId?: string | null;
  skipped?: boolean;
}

/** Same cap as the backend (MAX_IMPORT_FILES). */
export const MAX_IMPORT_FILES = 60;
