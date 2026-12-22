/**
 * Gmail bank alerts + statement import. Keep in sync with the backend
 * (src/agent/handlers/gmail.ts, src/agent/handlers/spendingStatements.ts).
 */

/** An institution id (backend institutions table); every bank and card can be picked. */
export type GmailBankId = string;

export interface GmailBankOption {
  id: GmailBankId;
  name: string;
  country: string;
  /** false: emails are collected but go to the review list until a reader exists. */
  parser: boolean;
  /** false: no known alert sender; the user finds it in their Gmail after connecting (older backends omit it). */
  knownSenders?: boolean;
}

export interface GmailStatus {
  /** Connecting new Gmail accounts is turned on in this deployment. */
  enabled: boolean;
  connected: boolean;
  email: string | null;
  status: 'active' | 'reconnect' | 'error' | null;
  banks: GmailBankId[];
  extraSenders: string[];
  /** Alert senders the user confirmed per bank (older backends omit it). */
  bankSenders?: Record<GmailBankId, string[]>;
  /** Picked banks with no sender to search yet (older backends omit it). */
  needsSender?: GmailBankId[];
  lastSyncAt: string | null;
  lastSuccessAt: string | null;
  backfill: { status: 'pending' | 'running' | 'done' | 'error'; processed: number };
  counts: { parsed: number; unmatched: number; ignored: number };
  catalog: GmailBankOption[];
  /** Gmail was connected once and then disconnected (older backends omit it). */
  disconnected?: { email: string; at: string } | null;
  /** Senders whose emails stopped being read lately, likely a new layout (older backends omit it). */
  drift?: GmailDrift[];
}

export interface GmailSelection {
  banks: GmailBankId[];
  extraSenders: string[];
  /** Omitted: the server keeps the saved ones for banks still picked. */
  bankSenders?: Record<GmailBankId, string[]>;
}

/** A sender found in the user's Gmail for a bank (GET /gmail/senders). */
export interface GmailSenderSuggestion {
  address: string;
  count: number;
  latestSubject: string;
  latestAt: string | null;
  looksLikeAlerts: boolean;
  /** Already saved for this bank. */
  selected: boolean;
}

export function selectionIsEmpty(s: GmailSelection): boolean {
  return s.banks.length === 0 && s.extraSenders.length === 0;
}

export interface GmailSyncResult {
  fetched: number;
  parsed: number;
  unmatched: number;
  backfill: GmailStatus['backfill']['status'];
}

/** Review-list emails grouped by sender + subject pattern (numbers folded). */
export interface GmailReviewGroup {
  sender: string;
  subjectKey: string;
  bankId: GmailBankId | null;
  bankName: string | null;
  /** Newest subject in the group. */
  sample: string;
  /** Gmail id of the newest email in the group (older backends: absent). */
  latestId?: string | null;
  count: number;
  latestAt: string | null;
  /** 'ignore' when the wording looks like a notice (OTP, KYC, maintenance...). */
  suggestion: 'ignore' | 'check';
  /** Read fine but held back: found in Spam, or Gmail couldn't verify the sender (older backends omit it). */
  held?: 'spam' | 'unverified' | null;
}

export interface GmailReview {
  total: number;
  groups: GmailReviewGroup[];
}

export type StatementAccountType = 'credit_card' | 'checking' | 'savings';

export interface StatementRow {
  /** YYYY-MM-DD */
  date: string;
  description: string;
  /** Always positive. */
  amount: number;
  /** debit = money out / charge; credit = money in / refund / payment. */
  direction: 'debit' | 'credit';
}

export interface SpendingAccount {
  id: string;
  institution: string;
  name: string | null;
  accountType: string;
  last4: string | null;
  currency: string;
  source: string;
  /** Imported statement rows on this account (absent on an older backend). */
  statement?: StatementReviewData | null;
}

export interface StatementReviewData {
  from: string;
  to: string;
  refunds: { count: number; amount: number };
  /** Card payments and own-account transfers with both halves found. */
  paired: number;
  /** Money sent out with no other half; not counted as spending. */
  unpaired: { count: number; amount: number };
  /** YYYY-MM with no rows between the first and last row. */
  emptyMonths: string[];
}

export type StatementAccountInput =
  | { accountId: string }
  | { bankName: string; accountType: StatementAccountType; last4: string | null; currency: string };

export interface StatementImportResult {
  imported: number;
  skipped: number;
  duplicatesFlagged: number;
  accountId: string;
}

export interface PdfStatement {
  rows: StatementRow[];
  bankName: string | null;
  accountType: StatementAccountType | null;
  last4: string | null;
  currency: string | null;
  /** Rows against the statement's own balances (absent on an older backend). */
  check?: { status: 'match' | 'mismatch' | 'unknown'; difference: number | null };
}

export interface PdfJobStatus {
  status: 'queued' | 'running' | 'done' | 'error';
  statement: PdfStatement | null;
  error: string | null;
}

/** Backend limit (Lambda request size): base64 of the file must fit in 6 MB. */
export const MAX_PDF_BYTES = 4_200_000;
export const MAX_STATEMENT_ROWS = 5000;

/** Link that opens one email in Gmail, in the connected account. */
export function gmailMessageUrl(messageId: string, account: string | null): string {
  const auth = account ? `?authuser=${encodeURIComponent(account)}` : '';
  return `https://mail.google.com/mail/${auth}#all/${encodeURIComponent(messageId)}`;
}

export interface GmailDrift {
  bankId: string | null;
  bankName: string | null;
  sender: string;
  unmatchedRecent: number;
  lastParsedAt: string | null;
}

export type CandidateKind = 'amount' | 'date' | 'card' | 'merchant';

/** One value found in an email that could be a field (from GET /gmail/review/{id}/preview). */
export interface EmailCandidate {
  id: string;
  kind: CandidateKind;
  index: number;
  raw: string;
  context: string;
  nth: number;
  value: number | string;
  currency?: string;
}

export interface GmailEmailPreview {
  id: string;
  subject: string;
  sender: string;
  receivedAt: string | null;
  /** Email text, fetched from Gmail for this view only (never stored). */
  text: string;
  candidates: {
    amounts: EmailCandidate[];
    dates: EmailCandidate[];
    cards: EmailCandidate[];
    merchants: EmailCandidate[];
    direction: 'debit' | 'credit' | 'both' | null;
  };
}

export type MapKind = 'purchase' | 'refund' | 'payment' | 'transfer' | 'income' | 'other';

export interface GmailFieldMapping {
  amount: string;
  date: string | null;
  card: string | null;
  merchant: string | null;
  direction: 'debit' | 'credit';
  accountType: StatementAccountType;
  kind: MapKind;
}

/** Kinds that fit each direction (same rule as the backend). */
export const MAP_KINDS: Record<'debit' | 'credit', readonly MapKind[]> = {
  debit: ['purchase', 'transfer', 'other'],
  credit: ['refund', 'income', 'payment', 'transfer', 'other'],
};
