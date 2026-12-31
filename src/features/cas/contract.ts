/** Mirrors the backend's /cas/* responses (backend docs/INDIA_CAS.md). */
export type CasHolds = 'mf' | 'demat' | 'both' | 'unknown';
export type CasCoverage = 'cas' | 'kite' | 'pending';

export interface CasAccount {
  id: number;
  kind: 'demat' | 'mf_folios';
  depository: string | null;
  brokerName: string | null;
  /** Last 4 of the demat client ID; the full number is never sent. */
  accountLast4: string | null;
  coveredBy: CasCoverage;
  suggested: string | null;
  lastStatementDate: string | null;
  holdings: number;
  /** Share of this account's shares that Kite also holds (0 to 1); null when none. Newer servers only. */
  kiteOverlap?: number | null;
  /** Counted from statements while most of its shares are in Kite too: it may be counted twice. Newer servers only. */
  kiteQuestion?: boolean;
}

export type CasImportStatus = 'queued' | 'running' | 'imported' | 'history' | 'wrong_password' | 'not_cas' | 'failed';

export interface CasImport {
  id: string;
  source: 'gmail' | 'upload';
  issuer: string | null;
  status: CasImportStatus | string;
  errorCode: string | null;
  periodFrom: string | null;
  periodTo: string | null;
  receivedAt: string | null;
  createdAt: string | null;
  fileName: string | null;
  accounts: number;
  positions: number;
  /** Who sent the email, as a domain (camsonline.com). Newer servers only. */
  senderDomain?: string | null;
  /** Could not be opened, and a newer imported statement already replaces it. Newer servers only. */
  superseded?: boolean;
}

export type CasAttention =
  | 'confirm_accounts'
  | 'kite_overlap'
  | 'wrong_password'
  | 'no_statements_found'
  | 'statements_stale'
  | 'statement_mismatch'
  | 'unconfirmed_funds';

/** A fund a newer statement leaves out, with nothing on record showing it was sold. It is still counted. */
export interface CasUnconfirmedFund {
  name: string | null;
  units: number;
  /** In rupees, at the last known price. */
  value: number | null;
  /** Date of the last statement that lists it. */
  lastSeen: string | null;
}

export interface CasStatus {
  identity: { panLast4: string; holds: CasHolds; hasDob: boolean; hasCamsPassword: boolean } | null;
  gmail: { connected: boolean; needsReconnect: boolean; backfillDone: boolean };
  accounts: CasAccount[];
  imports: CasImport[];
  /** Statements in the same inbox for another investor (HUF, spouse): skipped. */
  otherInvestorStatements: number;
  running: boolean;
  /** Unopened statements a newer imported one replaces, including any beyond the ones listed. Newer servers only. */
  supersededStatements?: number;
  lastStatementDate: string | null;
  /** Ids of accounts whose newest statement does not add up to the total printed on it. Newer servers only. */
  mismatchedAccounts?: number[];
  /** Newer servers only. */
  unconfirmedFunds?: CasUnconfirmedFund[];
  attention: CasAttention[];
}

/** CAMS "CAS - CAMS+KFintech" request page; the user fills and submits it. */
export const CAMS_CAS_URL = 'https://www.camsonline.com/Investors/Statements/Consolidated-Account-Statement';

export const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const MAX_CAS_PDF_BYTES = 4_000_000;

/** CAMS form rules (camsonline.com hint, Dec 2026); the backend checks the same. */
export function isValidCamsPassword(p: string): boolean {
  return (
    p.length >= 8 &&
    p.length <= 15 &&
    /^[A-Za-z]/.test(p) &&
    /[A-Z]/.test(p) &&
    /[0-9]/.test(p) &&
    /[@#$*_]/.test(p) &&
    /^[A-Za-z0-9@#$*_]+$/.test(p)
  );
}
