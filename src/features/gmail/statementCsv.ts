/**
 * Read a bank's CSV export in the browser and turn it into statement rows.
 * Banks differ: one signed Amount column, or separate Debit / Credit columns,
 * and dates in many shapes. The user confirms the column mapping.
 */
import type { StatementRow } from './contract';

export type DateOrder = 'YMD' | 'MDY' | 'DMY';

export interface CsvMapping {
  date: number;
  description: number;
  /** One signed column... */
  amount: number | null;
  /** ...or separate money-out / money-in columns. */
  debit: number | null;
  credit: number | null;
  /** For a single amount column: true when spending is shown as a negative number. */
  negativeIsSpend: boolean;
  dateOrder: DateOrder;
}

/** RFC 4180-ish: quoted fields, doubled quotes, CRLF or LF. Drops blank lines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((f) => f.trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((f) => f.trim() !== '')) rows.push(row);
  return rows.map((r) => r.map((f) => f.trim()));
}

function monthNumber(name: string): number | undefined {
  const n = name.toLowerCase();
  return MONTHS[n.slice(0, 4)] ?? MONTHS[n.slice(0, 3)];
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Parse a date cell to YYYY-MM-DD, or null. Numeric dates follow `order`. */
export function parseStatementDate(value: string, order: DateOrder): string | null {
  const v = value.trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(v);
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(v);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const y = Number(m[3]);
    return order === 'DMY' ? iso(y, b, a) : iso(y, a, b);
  }
  // 16 Dec 2026, 16-Dec-26
  m = /^(\d{1,2})[\s-]([A-Za-z]{3,9})[\s-,]+(\d{2,4})$/.exec(v);
  if (m) {
    const mon = monthNumber(m[2] ?? '');
    return mon ? iso(Number(m[3]), mon, Number(m[1])) : null;
  }
  // Dec 16, 2026
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(v);
  if (m) {
    const mon = monthNumber(m[1] ?? '');
    return mon ? iso(Number(m[3]), mon, Number(m[2])) : null;
  }
  return null;
}

/** "$1,234.50", "(12.00)", "-12", "12.00 CR", "₹1,00,000" → signed number, or null when empty. */
export function parseStatementAmount(value: string): number | null {
  let v = value.trim();
  if (!v) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(v)) {
    sign = -1;
    v = v.slice(1, -1);
  }
  if (/\bCR\.?$/i.test(v)) {
    sign = -sign;
    v = v.replace(/\bCR\.?$/i, '');
  } else if (/\bDR\.?$/i.test(v)) {
    v = v.replace(/\bDR\.?$/i, '');
  }
  v = v.replace(/[^\d.-]/g, '');
  if (v.startsWith('-')) {
    sign = -sign;
    v = v.slice(1);
  }
  if (!/^\d*\.?\d+$/.test(v)) return null;
  return sign * Number(v);
}

const has = (h: string, re: RegExp) => re.test(h.toLowerCase());

/** Best guess at the mapping from the header row. */
export function guessMapping(header: string[], sample: string[][]): CsvMapping {
  const find = (re: RegExp) => header.findIndex((h) => has(h, re));
  let date = find(/transaction date|^date|posted|txn date|value date/);
  if (date < 0) date = find(/date/);
  let description = find(/description|merchant|details|narration|particulars|payee|memo/);
  if (description < 0) description = header.findIndex((_, i) => i !== date);
  const debit = find(/debit|withdrawal|money out|paid out/);
  const credit = find(/credit|deposit|money in|paid in/);
  let amount = find(/amount|cad\$|usd\$|inr/);
  if (debit >= 0 && credit >= 0 && amount === debit) amount = -1;

  const dateCells = sample.map((r) => r[date] ?? '').filter(Boolean);
  let dateOrder: DateOrder = 'MDY';
  if (dateCells.some((d) => /^\d{4}/.test(d))) dateOrder = 'YMD';
  else if (dateCells.some((d) => Number(/^(\d{1,2})[-/.]/.exec(d)?.[1] ?? 0) > 12)) dateOrder = 'DMY';

  let negativeIsSpend = true;
  if (amount >= 0) {
    const values = sample.map((r) => parseStatementAmount(r[amount] ?? '')).filter((n): n is number => n != null);
    const negatives = values.filter((n) => n < 0).length;
    // Mostly positive numbers: the bank shows purchases as positive (typical for cards).
    negativeIsSpend = negatives * 2 >= values.length;
  }

  const useSplit = debit >= 0 && credit >= 0 && amount < 0;
  return {
    date: Math.max(date, 0),
    description: Math.max(description, 0),
    amount: useSplit ? null : Math.max(amount, 0),
    debit: useSplit ? debit : null,
    credit: useSplit ? credit : null,
    negativeIsSpend,
    dateOrder,
  };
}

export interface CsvConversion {
  rows: StatementRow[];
  /** 1-based data row numbers that could not be read (bad date or amount). */
  skipped: number[];
}

export function csvToRows(data: string[][], map: CsvMapping): CsvConversion {
  const rows: StatementRow[] = [];
  const skipped: number[] = [];
  data.forEach((r, i) => {
    const date = parseStatementDate(r[map.date] ?? '', map.dateOrder);
    const description = (r[map.description] ?? '').trim() || 'Statement entry';
    let signedSpend: number | null = null; // > 0 money out, < 0 money in
    if (map.amount != null) {
      const v = parseStatementAmount(r[map.amount] ?? '');
      if (v != null) signedSpend = map.negativeIsSpend ? -v : v;
    } else {
      const out = parseStatementAmount(r[map.debit ?? -1] ?? '');
      const inn = parseStatementAmount(r[map.credit ?? -1] ?? '');
      if (out != null && out !== 0) signedSpend = Math.abs(out);
      else if (inn != null && inn !== 0) signedSpend = -Math.abs(inn);
      else if (out === 0 || inn === 0) signedSpend = 0;
    }
    if (!date || signedSpend == null) {
      skipped.push(i + 1);
      return;
    }
    if (signedSpend === 0) return;
    rows.push({
      date,
      description: description.slice(0, 500),
      amount: Math.round(Math.abs(signedSpend) * 100) / 100,
      direction: signedSpend > 0 ? 'debit' : 'credit',
    });
  });
  return { rows, skipped };
}

/** Header row present? True when the first row has no parseable date and amount. */
export function looksLikeHeader(first: string[]): boolean {
  const anyDate = first.some((c) => parseStatementDate(c, 'MDY') || parseStatementDate(c, 'DMY'));
  return !anyDate;
}
