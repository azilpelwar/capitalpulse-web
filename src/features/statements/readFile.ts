/**
 * Turn a file the user dropped into what the import needs. A CSV is read
 * here, in the browser: a known bank export or a format whose columns the
 * user confirmed before becomes accounts with rows; any other CSV waits for
 * the user to confirm its columns. A PDF is passed on to be read on the server.
 */
import { MAX_PDF_BYTES, MAX_STATEMENT_ROWS } from '@/features/gmail/contract';
import { detectProfile, formatKey, last4FromFileName } from '@/features/gmail/bankProfiles';
import type { CatalogEntry } from '@/features/connections/catalog';
import { amountMark, csvToRows, findTable, guessMapping, parseCsv, readDateOrder, signByDirection, type CsvMapping } from '@/features/gmail/statementCsv';
import { bankNamedIn } from './bankName';
import type { DetectedAccountInput } from './contract';

export interface SavedMapping {
  formatKey: string;
  bankName: string;
  mapping: CsvMapping;
}

export interface PendingColumns {
  header: string[];
  data: string[][];
  mapping: CsvMapping;
  /** False when the file has no row of column names. */
  hasHeader: boolean;
  last4: string | null;
  /** The bank the file or the user names, when there is no doubt. */
  bankName: string | null;
  /** Every date can be read as month/day or day/month, so the user has to say. */
  dateUncertain: boolean;
}

export type FileReading =
  | { type: 'csv'; accounts: DetectedAccountInput[]; unread: number }
  | { type: 'columns'; pending: PendingColumns }
  | { type: 'pdf'; dataBase64: string }
  | { type: 'error'; message: string };

const TOO_MANY = `One file can hold up to ${MAX_STATEMENT_ROWS.toLocaleString('en-CA')} transactions. Export a shorter period.`;

async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
const isCsv = (file: File) => /csv|text\/plain/.test(file.type) || /\.(csv|txt)$/i.test(file.name);

/** What the caller knows about the banks. */
export interface ReadContext {
  savedMappings: readonly SavedMapping[];
  /** The bank the user picked before adding files, by name. */
  bankHint: string | null;
  /** The banks CapitalPulse lists; a file that names one is labelled with it. */
  banks?: readonly CatalogEntry[];
}

/** Column that names the account or card of each row, or -1. */
function accountColumn(header: string[], data: string[][]): number {
  const masked = /^[\dxX*•. -]*[xX*•]{2,}[\dxX*•. -]*\d{4}$/;
  return header.findIndex((h, i) => {
    const values = data.map((r) => (r[i] ?? '').trim()).filter(Boolean);
    if (values.length < data.length * 0.9 || values.length === 0) return false;
    const digits = values.every((v) => /\d{4}\D*$/.test(v) && !/[.,]\d{2}$/.test(v));
    const name = h.toLowerCase();
    if (/card|account|acct|a\/c/.test(name) && !/type|name|holder|member$|currency/.test(name)) return digits && new Set(values).size <= 20;
    return values.every((v) => masked.test(v)) && new Set(values).size <= 20;
  });
}

/** Column that names the currency of each row's amount, or -1. */
function currencyColumn(header: string[], data: string[][]): number {
  return header.findIndex((h, i) => {
    if (!/currency|\bccy\b/i.test(h) || /original|foreign|transaction currency|merchant/i.test(h)) return false;
    const values = data.map((r) => (r[i] ?? '').trim()).filter(Boolean);
    return values.length > 0 && values.every((v) => /^[A-Za-z]{3}$/.test(v));
  });
}

/** "CAD$", "Amount (INR)", "Amount USD" → the code; null when the name has none. */
function currencyInName(name: string): string | null {
  const code = /(?:^|[^A-Za-z])([A-Z]{3})(?:\$|[^A-Za-z]|$)/.exec(name)?.[1];
  return code && Intl.supportedValuesOf('currency').includes(code) ? code : null;
}

/** The rows of a CSV whose columns are known: one account, or one per card or account number and currency in the file. */
export function columnsToAccounts(
  pending: Pick<PendingColumns, 'header' | 'data' | 'last4'>,
  mapping: CsvMapping,
  bankName: string | null,
): { accounts: DetectedAccountInput[]; unread: number } {
  const { header, data } = pending;
  const mark = amountMark(data, mapping);
  const whole = csvToRows(data, mapping, mark);
  const iAccount = accountColumn(header, data);
  const iCurrency = currencyColumn(header, data);
  const amountName = header[mapping.amount ?? mapping.debit ?? -1] ?? '';
  const nameCurrency = currencyInName(amountName);
  const groups = new Map<string, DetectedAccountInput>();
  const skipped = new Set(whole.skipped);
  data.forEach((r, i) => {
    if (skipped.has(i + 1)) return;
    const row = csvToRows([r], mapping, mark).rows[0];
    if (!row) return;
    const last4 = (iAccount >= 0 ? /(\d{4})\D*$/.exec(r[iAccount] ?? '')?.[1] : null) ?? pending.last4;
    const currency = (iCurrency >= 0 ? (r[iCurrency] ?? '').trim().toUpperCase() : '') || nameCurrency;
    const key = `${last4 ?? ''}|${currency ?? ''}`;
    let g = groups.get(key);
    if (!g) {
      g = { bankName, kind: null, kindStated: false, kindText: null, last4, currency, rows: [] };
      groups.set(key, g);
    }
    g.rows.push(row);
  });
  return { accounts: [...groups.values()], unread: whole.skipped.length };
}

/** Key of a layout. A file with no column names is known by how many columns it has. */
export function layoutKey(pending: Pick<PendingColumns, 'header' | 'hasHeader'>): string {
  return formatKey(pending.hasHeader ? pending.header : ['no column names', String(pending.header.length)]);
}

/**
 * Read a file with columns the user confirmed for an earlier one. Two banks
 * can use the same column names and still differ in the order of day and
 * month, or in which sign means money out. So the earlier answer is used only
 * when nothing in this file speaks against it; otherwise the user is asked.
 */
export function readWithSaved(pending: PendingColumns, saved: SavedMapping): { accounts: DetectedAccountInput[]; unread: number } | null {
  const guess = pending.mapping;
  const m = saved.mapping;
  const bank = pending.bankName ?? (saved.bankName || null);
  const sameBank = pending.bankName != null && pending.bankName === saved.bankName;
  if (pending.bankName != null && saved.bankName && !sameBank) return null;
  if (!pending.dateUncertain && m.dateOrder !== guess.dateOrder) return null;
  if (!sameBank && m.amount != null && m.amount === guess.amount && m.negativeIsSpend !== guess.negativeIsSpend) return null;
  if (!pending.hasHeader && (['date', 'description', 'amount', 'debit', 'credit'] as const).some((k) => m[k] !== guess[k])) return null;
  const read = columnsToAccounts(pending, m, bank);
  const count = read.accounts.reduce((n, a) => n + a.rows.length, 0);
  // Most rows unreadable: the layout has changed.
  return count > 0 && read.unread <= count ? read : null;
}

const tooLong = (accounts: readonly DetectedAccountInput[]) => accounts.some((a) => a.rows.length > MAX_STATEMENT_ROWS);

export async function readStatementFile(file: File, ctx: ReadContext): Promise<FileReading> {
  if (isPdf(file)) {
    if (file.size > MAX_PDF_BYTES) return { type: 'error', message: 'PDF must be 4 MB or smaller. Try one statement period at a time.' };
    return { type: 'pdf', dataBase64: await fileToBase64(file) };
  }
  if (!isCsv(file)) return { type: 'error', message: 'Only CSV and PDF files can be read. Export this one as CSV or PDF.' };

  const all = parseCsv(await file.text());
  if (all.length === 0) return { type: 'error', message: 'This file has no rows.' };
  const { header, data: rawData, hasHeader, preamble } = findTable(all);

  // Whose file it is: what the file says, or the bank the user picked. When
  // the two disagree neither is assumed, and the review asks.
  const named = bankNamedIn([file.name, ...preamble.map((r) => r.join(' '))], ctx.banks ?? []);
  const hint = ctx.bankHint;
  const conflict = named != null && hint != null && named.name !== hint;
  let evidence = conflict ? null : (named?.name ?? hint);
  const last4 = last4FromFileName(file.name);

  // A known bank export: fixed rules, nothing to confirm. Its rules hold only
  // for that bank: another one with the same columns goes through the questions below.
  const known = hasHeader ? detectProfile(header) : null;
  const isItsBank =
    known != null &&
    (!known.sharedLayout || (!conflict && (evidence == null || (ctx.banks ?? []).some((b) => b.name === evidence && b.statementProfile === known.id))));
  if (known && isItsBank) {
    const read = known.convert(header, rawData);
    // Some downloads leave the card number out; the file name may have it.
    const fileLast4 = read.groups.length === 1 ? last4 : null;
    const accounts = read.groups
      .filter((g) => g.rows.length > 0)
      .map((g) => ({
        bankName: g.account.bankName,
        kind: g.account.kind,
        kindStated: g.account.kind != null,
        kindText: g.account.kindText,
        last4: g.account.last4 ?? fileLast4,
        currency: g.account.currency,
        rows: g.rows,
      }));
    if (accounts.length === 0) return { type: 'error', message: 'No transactions were found in this file.' };
    if (tooLong(accounts)) return { type: 'error', message: TOO_MANY };
    return { type: 'csv', accounts, unread: read.skipped };
  }
  // The columns say one bank and only the user's earlier pick says another: ask.
  if (known && named == null) evidence = null;

  const data = signByDirection(header, rawData);
  const mapping = guessMapping(header, data);
  const dates = readDateOrder(data.map((r) => r[mapping.date] ?? ''));
  const pending: PendingColumns = { header, data, mapping, hasHeader, last4, bankName: evidence, dateUncertain: !dates.certain };
  const key = layoutKey(pending);
  for (const saved of ctx.savedMappings.filter((m) => m.formatKey === key)) {
    const read = readWithSaved(pending, saved);
    if (!read) continue;
    if (tooLong(read.accounts)) return { type: 'error', message: TOO_MANY };
    return { type: 'csv', ...read };
  }
  return { type: 'columns', pending };
}
