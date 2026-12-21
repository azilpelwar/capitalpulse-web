/**
 * Known bank CSV exports, read with fixed rules (no AI). Each profile knows
 * where the user downloads the file and how to turn rows into statement rows.
 *
 * Formats are taken from public importers and checked by header names, so a
 * file that doesn't match falls back to the column-mapping screen:
 * - RBC "Download Transactions": Account Type, Account Number, Transaction
 *   Date (M/D/YYYY), Cheque Number, Description 1, Description 2, CAD$, USD$.
 *   Money out and card purchases are negative. One file can hold several
 *   accounts, so rows are grouped by account. Only the last 4 digits of the
 *   account number are kept.
 * - MBNA: Posted Date (MM/DD/YYYY), Payee, Address, Amount. Purchases negative.
 * - PC Financial Mastercard: Description, Type, Card Holder Name, Date
 *   (MM/DD/YYYY), Time, Amount. Direction comes from Type (payments and
 *   credits are money in).
 */
import type { StatementAccountType, StatementRow } from './contract';
import { parseStatementAmount, parseStatementDate } from './statementCsv';

export type BankProfileId = 'rbc' | 'mbna' | 'pcf';

export interface ProfileAccount {
  bankName: string;
  accountType: StatementAccountType;
  last4: string | null;
  currency: string;
}

export interface ProfileGroup {
  account: ProfileAccount;
  /** e.g. "Visa ••9876" */
  label: string;
  rows: StatementRow[];
}

export interface BankProfile {
  id: BankProfileId;
  name: string;
  /** Short how-to, in order. */
  steps: string[];
  /** What the download covers, and what to do for older history. */
  note: string;
  detect: (header: string[]) => boolean;
  convert: (header: string[], data: string[][]) => { groups: ProfileGroup[]; skipped: number };
}

const norm = (h: string) => h.trim().toLowerCase().replace(/\s+/g, ' ');
const col = (header: string[], name: string) => header.findIndex((h) => norm(h) === name);
const hasAll = (header: string[], names: string[]) => names.every((n) => col(header, n) >= 0);
const cell = (row: string[], i: number) => (i >= 0 ? (row[i] ?? '').trim() : '');

function last4Of(value: string): string | null {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : null;
}

function rowFrom(date: string | null, description: string, signed: number | null, negativeIsSpend: boolean): StatementRow | null {
  if (!date || signed == null || signed === 0) return null;
  const spend = negativeIsSpend ? -signed : signed;
  return {
    date,
    description: (description || 'Statement entry').slice(0, 500),
    amount: Math.round(Math.abs(spend) * 100) / 100,
    direction: spend > 0 ? 'debit' : 'credit',
  };
}

function rbcAccountType(type: string): StatementAccountType {
  const t = type.toLowerCase();
  if (t.includes('saving')) return 'savings';
  if (t.includes('chequing') || t.includes('checking')) return 'checking';
  return 'credit_card';
}

const FOREIGN_NOTE = /^\d[\d,.]*\s+[A-Z]{3}\s+@\s+[\d.]+$/;

const rbc: BankProfile = {
  id: 'rbc',
  name: 'RBC Royal Bank',
  steps: [
    'Sign in to RBC Online Banking on a computer (the mobile app has no download).',
    'Open the account or credit card.',
    'Select Download above the transactions list.',
    'Choose CSV, pick the date range, and select Continue.',
  ],
  note: 'RBC downloads only reach back a few months. For older history, upload your monthly e-statement PDFs.',
  detect: (h) => hasAll(h, ['account type', 'account number', 'transaction date', 'description 1', 'cad$']),
  convert(header, data) {
    const iType = col(header, 'account type');
    const iNum = col(header, 'account number');
    const iDate = col(header, 'transaction date');
    const iD1 = col(header, 'description 1');
    const iD2 = col(header, 'description 2');
    const iCad = col(header, 'cad$');
    const iUsd = col(header, 'usd$');
    const groups = new Map<string, ProfileGroup>();
    let skipped = 0;
    for (const r of data) {
      const cad = parseStatementAmount(cell(r, iCad));
      const usd = parseStatementAmount(cell(r, iUsd));
      const currency = cad == null && usd != null ? 'USD' : 'CAD';
      const d2 = cell(r, iD2);
      const description = [cell(r, iD1), FOREIGN_NOTE.test(d2) ? '' : d2].filter(Boolean).join(' ');
      const row = rowFrom(parseStatementDate(cell(r, iDate), 'MDY'), description, cad ?? usd, true);
      if (!row) {
        skipped += 1;
        continue;
      }
      const type = cell(r, iType) || 'Account';
      const last4 = last4Of(cell(r, iNum));
      const key = `${type}|${last4 ?? ''}|${currency}`;
      let g = groups.get(key);
      if (!g) {
        g = {
          account: { bankName: 'RBC', accountType: rbcAccountType(type), last4, currency },
          label: `${type}${last4 ? ` ••${last4}` : ''}${currency !== 'CAD' ? ` (${currency})` : ''}`,
          rows: [],
        };
        groups.set(key, g);
      }
      g.rows.push(row);
    }
    return { groups: [...groups.values()], skipped };
  },
};

const mbna: BankProfile = {
  id: 'mbna',
  name: 'MBNA',
  steps: [
    'Sign in to MBNA online banking on a computer.',
    'Open your credit card and go to its transactions or statements.',
    'Choose the download option and pick CSV.',
  ],
  note: "We couldn't confirm MBNA's exact menu names; look for Download next to the transactions or on a statement.",
  detect: (h) => hasAll(h, ['posted date', 'payee', 'amount']),
  convert(header, data) {
    const iDate = col(header, 'posted date');
    const iPayee = col(header, 'payee');
    const iAmount = col(header, 'amount');
    const rows: StatementRow[] = [];
    let skipped = 0;
    for (const r of data) {
      const row = rowFrom(parseStatementDate(cell(r, iDate), 'MDY'), cell(r, iPayee), parseStatementAmount(cell(r, iAmount)), true);
      if (row) rows.push(row);
      else skipped += 1;
    }
    return {
      groups: [{ account: { bankName: 'MBNA', accountType: 'credit_card', last4: null, currency: 'CAD' }, label: 'MBNA card', rows }],
      skipped,
    };
  },
};

const PCF_CREDIT = /payment|credit|refund|return|reversal/i;

const pcf: BankProfile = {
  id: 'pcf',
  name: 'PC Financial Mastercard',
  steps: [
    'Sign in at pcfinancial.ca on a computer.',
    'Select Transactions.',
    'Select Export CSV. The file has about the last year of transactions.',
  ],
  note: 'Older history: upload PDF statements.',
  detect: (h) => hasAll(h, ['description', 'type', 'date', 'amount']) && col(h, 'card holder name') >= 0,
  convert(header, data) {
    const iDesc = col(header, 'description');
    const iType = col(header, 'type');
    const iDate = col(header, 'date');
    const iAmount = col(header, 'amount');
    const rows: StatementRow[] = [];
    let skipped = 0;
    for (const r of data) {
      const date = parseStatementDate(cell(r, iDate), 'MDY');
      const amount = parseStatementAmount(cell(r, iAmount));
      if (!date || amount == null || amount === 0) {
        skipped += 1;
        continue;
      }
      rows.push({
        date,
        description: (cell(r, iDesc) || 'Statement entry').slice(0, 500),
        amount: Math.round(Math.abs(amount) * 100) / 100,
        direction: PCF_CREDIT.test(cell(r, iType)) ? 'credit' : 'debit',
      });
    }
    return {
      groups: [
        { account: { bankName: 'PC Financial', accountType: 'credit_card', last4: null, currency: 'CAD' }, label: 'PC Financial Mastercard', rows },
      ],
      skipped,
    };
  },
};

export const BANK_PROFILES: BankProfile[] = [rbc, mbna, pcf];

export function profileById(id: BankProfileId | null | undefined): BankProfile | null {
  return BANK_PROFILES.find((p) => p.id === id) ?? null;
}

export function detectProfile(header: string[]): BankProfile | null {
  return BANK_PROFILES.find((p) => p.detect(header)) ?? null;
}

// ---------------------------------------------------------------------------
// Unknown formats: saved mappings and masked shapes
// ---------------------------------------------------------------------------

/** Stable key for a header row (FNV-1a, two seeds → 16 hex chars). */
export function formatKey(header: string[]): string {
  const text = header.map(norm).join('|');
  const fnv = (seed: number) => {
    let h = seed >>> 0;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  };
  return fnv(0x811c9dc5) + fnv(0x01234567);
}

export type CsvShape =
  | 'empty'
  | 'date-iso'
  | 'date-slash'
  | 'date-text'
  | 'money'
  | 'money-negative'
  | 'integer'
  | 'text'
  | 'code';

function shapeOfCell(v: string): CsvShape {
  const s = v.trim();
  if (!s) return 'empty';
  if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(s)) return 'date-iso';
  if (/^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(s)) return 'date-slash';
  if (/^(\d{1,2}[\s-][A-Za-z]{3,9}[\s-,]+\d{2,4}|[A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4})$/.test(s)) return 'date-text';
  if (/^(-|\().*\d/.test(s) && parseStatementAmount(s) != null) return 'money-negative';
  if (/^[$₹€£]?\s?[\d,]*\d\.\d{2}(\s?(CR|DR))?$/i.test(s)) return 'money';
  if (/^\d+$/.test(s)) return 'integer';
  if (s.length <= 6 && /^[A-Za-z0-9-]+$/.test(s)) return 'code';
  return 'text';
}

/**
 * One masked shape per column: the most common non-empty shape in the
 * sample, with money-negative winning over money when any value is negative.
 * Only these labels leave the browser, never the values.
 */
export function columnShapes(columns: number, sample: string[][]): CsvShape[] {
  return Array.from({ length: columns }, (_, i) => {
    const counts = new Map<CsvShape, number>();
    for (const r of sample) {
      const s = shapeOfCell(r[i] ?? '');
      if (s !== 'empty') counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    if (counts.size === 0) return 'empty';
    if (counts.has('money-negative') && (counts.has('money') || counts.size === 1)) return 'money-negative';
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
  });
}

/** Header cells safe to send: no 4+ digit runs (the server refuses those too). */
export function headerIsShareable(header: string[]): boolean {
  return header.length >= 2 && header.length <= 40 && header.every((h) => h.length <= 60 && !/\d{4,}/.test(h));
}
