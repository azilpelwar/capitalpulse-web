/**
 * Turn a file the user dropped into what the import needs. A CSV is read
 * here, in the browser: a known bank export or a format whose columns the
 * user confirmed before becomes accounts with rows; any other CSV waits for
 * the user to confirm its columns. A PDF is passed on to be read on the server.
 */
import { MAX_PDF_BYTES, MAX_STATEMENT_ROWS } from '@/features/gmail/contract';
import { detectProfile, formatKey, last4FromFileName } from '@/features/gmail/bankProfiles';
import { csvToRows, guessMapping, looksLikeHeader, parseCsv, type CsvMapping } from '@/features/gmail/statementCsv';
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
  /** False when the file has no header row, so its format can't be remembered. */
  hasHeader: boolean;
  last4: string | null;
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

/** The rows of a CSV whose columns are known, as one account. */
export function columnsToAccount(
  pending: Pick<PendingColumns, 'data' | 'last4'>,
  mapping: CsvMapping,
  bankName: string | null,
): { account: DetectedAccountInput; unread: number } {
  const { rows, skipped } = csvToRows(pending.data, mapping);
  return {
    account: { bankName, kind: null, kindStated: false, kindText: null, last4: pending.last4, currency: null, rows },
    unread: skipped.length,
  };
}

export async function readStatementFile(
  file: File,
  ctx: { savedMappings: readonly SavedMapping[]; bankHint: string | null },
): Promise<FileReading> {
  if (isPdf(file)) {
    if (file.size > MAX_PDF_BYTES) return { type: 'error', message: 'PDF must be 4 MB or smaller. Try one statement period at a time.' };
    return { type: 'pdf', dataBase64: await fileToBase64(file) };
  }
  if (!isCsv(file)) return { type: 'error', message: 'Only CSV and PDF files can be read. Export this one as CSV or PDF.' };

  const all = parseCsv(await file.text());
  const first = all[0];
  if (!first) return { type: 'error', message: 'This file has no rows.' };
  const hasHeader = looksLikeHeader(first);
  const header = hasHeader ? first : first.map((_, i) => `Column ${i + 1}`);
  const data = hasHeader ? all.slice(1) : all;

  // A known bank export: fixed rules, nothing to confirm.
  const known = hasHeader ? detectProfile(header) : null;
  if (known) {
    const read = known.convert(header, data);
    // Some downloads leave the card number out; the file name may have it.
    const fileLast4 = read.groups.length === 1 ? last4FromFileName(file.name) : null;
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
    if (accounts.some((a) => a.rows.length > MAX_STATEMENT_ROWS)) return { type: 'error', message: TOO_MANY };
    return { type: 'csv', accounts, unread: read.skipped };
  }

  const last4 = last4FromFileName(file.name);
  const saved = hasHeader ? ctx.savedMappings.find((m) => m.formatKey === formatKey(header)) : undefined;
  if (saved) {
    const { account, unread } = columnsToAccount({ data, last4 }, saved.mapping, saved.bankName || ctx.bankHint);
    if (account.rows.length > MAX_STATEMENT_ROWS) return { type: 'error', message: TOO_MANY };
    // A saved mapping that reads nothing no longer fits: ask again.
    if (account.rows.length > 0) return { type: 'csv', accounts: [account], unread };
  }
  return { type: 'columns', pending: { header, data, mapping: guessMapping(header, data.slice(0, 50)), hasHeader, last4 } };
}
