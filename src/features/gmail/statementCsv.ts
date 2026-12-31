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

const DELIMITERS = [',', ';', '\t', '|'] as const;

/** The separator that splits the first lines into the most regular table. */
function detectDelimiter(text: string): string {
  const start = text.slice(0, 20_000);
  let best = ',';
  let bestScore = 0;
  for (const d of DELIMITERS) {
    const widths = new Map<number, number>();
    for (const row of parseCsv(start, d).slice(0, 60)) widths.set(row.length, (widths.get(row.length) ?? 0) + 1);
    // Lines that share a width of two or more, weighted by the number of splits.
    const score = Math.max(0, ...[...widths].map(([width, lines]) => (width - 1) * lines));
    if (score > bestScore) [best, bestScore] = [d, score];
  }
  // A decimal comma splits every amount in two; a table that is regular with
  // ";", a tab or "|" as well was written with that separator.
  if (best === ',') {
    for (const d of DELIMITERS.slice(1)) {
      const rows = parseCsv(start, d).slice(0, 60);
      if (rows.length > 1 && rows.filter((r) => r.length >= 3).length >= rows.length * 0.8) return d;
    }
  }
  return best;
}

/**
 * RFC 4180-ish: quoted fields, doubled quotes, CRLF or LF. Drops blank lines.
 * The separator is worked out from the file when it isn't given.
 */
export function parseCsv(text: string, delimiter: string = detectDelimiter(text)): string[][] {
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
    // A quote inside a value ('5" PIPE') is only a character.
    if (ch === '"' && field.trim() === '') {
      quoted = true;
      field = '';
    } else if (ch === delimiter) {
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
  // "12/01/2026 10:15 AM": the time adds nothing.
  const v = value.trim().replace(/[ T]\d{1,2}:\d{2}.*$/, '');
  // 20261216
  let m = /^((?:19|20)\d{2})(\d{2})(\d{2})$/.exec(v);
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(v);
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

export type DecimalMark = '.' | ',';

/** A value whose last separator has one or two digits after it shows which mark is the decimal one. */
const shownDecimal = (v: string): DecimalMark | null => (/([.,])\d{1,2}(?!\d)[^\d.,]*$/.exec(v)?.[1] as DecimalMark | undefined) ?? null;

/** The decimal mark a column uses, so that "1.234" next to "12,50" is read as 1234. */
export function decimalMark(values: readonly string[]): DecimalMark {
  let comma = 0;
  let dot = 0;
  for (const v of values) {
    const mark = shownDecimal(v);
    if (mark === ',') comma += 1;
    else if (mark === '.') dot += 1;
  }
  return comma > dot ? ',' : '.';
}

/**
 * "$1,234.50", "1.234,50", "(12.00)", "-12", "12.00-", "12.00 CR", "₹1,00,000"
 * → signed number, or null when empty. `mark` settles a value that shows no
 * decimals of its own ("1.234").
 */
export function parseStatementAmount(value: string, mark: DecimalMark = '.'): number | null {
  let v = value.trim().replace(/[−–]/g, '-');
  if (!v) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(v)) {
    sign = -1;
    v = v.slice(1, -1);
  }
  if (/(?<![A-Z])CR\.?$/i.test(v)) {
    sign = -sign;
    v = v.replace(/CR\.?$/i, '');
  } else if (/(?<![A-Z])DR\.?$/i.test(v)) {
    v = v.replace(/DR\.?$/i, '');
  }
  // "Rs." and "C$." are not part of the number.
  v = v.replace(/[A-Za-z]+\.?/g, '').replace(/[^\d.,-]/g, '');
  if (v.startsWith('-') || v.endsWith('-')) {
    sign = -sign;
    v = v.replace(/^-|-$/g, '');
  }
  const decimal = shownDecimal(v) ?? mark;
  const grouping = decimal === ',' ? /\./g : /,/g;
  // "1.234.567": a mark that repeats groups thousands, whatever the column uses.
  const repeats = v.split(decimal).length > 2;
  v = repeats ? v.replace(/[.,]/g, '') : v.replace(grouping, '').replace(',', '.');
  if (!/^\d*\.?\d+$/.test(v)) return null;
  return sign * Number(v);
}

/** True for a cell that is an amount and nothing else ("-1,234.50", "12,34 EUR", "₹500"). */
export function isMoneyCell(value: string): boolean {
  const v = value.trim();
  if (!/\d/.test(v) || parseStatementDate(v, 'MDY') || parseStatementDate(v, 'DMY')) return false;
  if (!/^[-+(−]?\s*(?:[A-Z]{1,3}\s?\$?|[A-Z]{0,2}[$€£₹¥]|Rs\.?)?\s*[-+−]?\s*\d[\d.,' \u00a0]*\s*(?:[A-Z]{3}|[$€£₹¥]|CR\.?|DR\.?)?\s*[-)]?$/i.test(v) && !/^-?\.\d+$/.test(v)) return false;
  // A long run of digits is a card, account or reference number.
  return !/\d{9,}/.test(v) && parseStatementAmount(v) != null;
}

export interface DateReading {
  order: DateOrder;
  /** False when every date reads both ways (03/04/2026) and nothing in the file settles it. */
  certain: boolean;
}

/** The order of day and month, from every date in the file. */
export function readDateOrder(cells: readonly string[], today: Date = new Date()): DateReading {
  const dates = cells.map((c) => c.trim().replace(/[ T]\d{1,2}:\d{2}.*$/, '')).filter(Boolean);
  const numeric = dates.map((d) => /^(\d{1,2})([-/.])(\d{1,2})\2\d{2,4}$/.exec(d)).filter((m): m is RegExpExecArray => m != null);
  if (numeric.length === 0) {
    return { order: dates.some((d) => /^\d{4}/.test(d)) ? 'YMD' : 'MDY', certain: true };
  }
  const dayFirst = numeric.some((m) => Number(m[1]) > 12);
  const monthFirst = numeric.some((m) => Number(m[3]) > 12);
  if (dayFirst !== monthFirst) return { order: dayFirst ? 'DMY' : 'MDY', certain: true };
  if (numeric.every((m) => m[2] === '.')) return { order: 'DMY', certain: !monthFirst };
  if (dayFirst) return { order: 'MDY', certain: false };
  // A statement has no dates in the future.
  const limit = new Date(today.getTime() + 2 * 86_400_000).toISOString().slice(0, 10);
  const possible = (['MDY', 'DMY'] as const).filter((order) => numeric.every((m) => (parseStatementDate(m[0], order) ?? '9999') <= limit));
  if (possible.length === 1) return { order: possible[0]!, certain: true };
  // Day and month equal in every date: both readings give the same days.
  return { order: 'MDY', certain: numeric.every((m) => Number(m[1]) === Number(m[3])) };
}

const NOT_AN_AMOUNT = /balance|\bbal\b|limit|date|number|\bno\b|\btype\b|category|foreign|original|exchange|\brate\b|\bfee|commission|points|rewards/;
const NOT_A_DESCRIPTION = /category|type|code|city|address|state|country|date|amount|number|\bno\b/;
const DEBIT_WORD = /^(d|dr|db|debit|withdrawal)\.?$/i;
const CREDIT_WORD = /^(c|cr|credit|deposit)\.?$/i;

const columnOf = (data: readonly string[][], i: number) => data.map((r) => (r[i] ?? '').trim()).filter(Boolean);
const share = (values: readonly string[], ok: (v: string) => boolean) => (values.length === 0 ? 0 : values.filter(ok).length / values.length);
const isMoneyColumn = (values: readonly string[]) => share(values, isMoneyCell) >= 0.9;
const isDateCell = (v: string) => Boolean(parseStatementDate(v, 'MDY') || parseStatementDate(v, 'DMY'));

/** First column whose name fits, trying the best name first. */
function named(header: readonly string[], names: readonly RegExp[], not: RegExp | null = null): number {
  for (const re of names) {
    const i = header.findIndex((h) => re.test(h.toLowerCase()) && !not?.test(h.toLowerCase()));
    if (i >= 0) return i;
  }
  return -1;
}

/** The column that only says Debit or Credit (DR/CR), or -1. */
function directionColumn(columns: number, data: readonly string[][]): number {
  for (let i = 0; i < columns; i += 1) {
    const values = columnOf(data, i);
    if (values.length > 0 && values.length >= data.length * 0.8 && share(values, (v) => DEBIT_WORD.test(v) || CREDIT_WORD.test(v)) >= 0.95) return i;
  }
  return -1;
}

/**
 * Best guess at the mapping: column names first, then what the columns hold.
 * Every row given is looked at, so pass the whole file.
 */
export function guessMapping(header: string[], data: string[][]): CsvMapping {
  const columns = Math.max(header.length, ...data.slice(0, 200).map((r) => r.length));
  const all = Array.from({ length: columns }, (_, i) => i);
  const values = all.map((i) => columnOf(data, i));

  let date = named(header, [/transaction date|trans\.? date|txn\.? date/, /^date$/, /^date|posted|posting/, /value date/, /date/]);
  if (date < 0 || (values[date]!.length > 0 && share(values[date]!, isDateCell) === 0)) {
    const byContent = all.findIndex((i) => share(values[i]!, isDateCell) >= 0.8);
    if (byContent >= 0) date = byContent;
  }

  // Money columns: the names, then the values.
  let debit = named(header, [/debit|withdraw|money out|paid out|funds out|outflow/, /charge|spent|^out$/], NOT_AN_AMOUNT);
  let credit = named(header, [/credit|deposit|money in|paid in|funds in|inflow/, /payment|^in$/], NOT_AN_AMOUNT);
  const moneyOrEmpty = (i: number) => i >= 0 && (values[i]!.length === 0 || isMoneyColumn(values[i]!));
  let split = debit >= 0 && credit >= 0 && debit !== credit && moneyOrEmpty(debit) && moneyOrEmpty(credit);
  let amount = split ? -1 : named(header, [/^amount/, /amount|cad\$|usd\$|\binr\b/], NOT_AN_AMOUNT);
  if (!split && amount < 0) amount = [debit, credit].find((i) => i >= 0 && isMoneyColumn(values[i]!)) ?? -1;
  if (!split && amount < 0) {
    const candidates = all.filter((i) => i !== date && isMoneyColumn(values[i]!) && !NOT_AN_AMOUNT.test((header[i] ?? '').toLowerCase()));
    // Whole numbers beside a column with cents are cheque or reference numbers.
    const cents = candidates.filter((i) => values[i]!.some((v) => shownDecimal(v) != null));
    const money = cents.length > 0 ? cents : candidates;
    const maybeMoney = (i: number) => values[i]!.length === 0 || money.includes(i);
    // Two columns side by side where each row fills only one: money out, money in.
    const pair = all.find((i) => {
      if (i === date || i + 1 === date || i + 1 >= columns) return false;
      if (!maybeMoney(i) || !maybeMoney(i + 1) || values[i]!.length + values[i + 1]!.length === 0) return false;
      const filled = (r: string[], c: number) => Boolean(parseStatementAmount(r[c] ?? ''));
      if (values[i]!.length === data.length || values[i + 1]!.length === data.length) {
        // A full column beside an empty one is a pair only if it has no signs.
        const full = values[i]!.length === data.length ? i : i + 1;
        if (values[full === i ? i + 1 : i]!.length > 0 && !data.every((r) => filled(r, i) !== filled(r, i + 1))) return false;
        if (values[full]!.some((v) => (parseStatementAmount(v) ?? 0) < 0)) return false;
      }
      return data.every((r) => !(filled(r, i) && filled(r, i + 1)));
    });
    if (pair !== undefined) {
      split = true;
      debit = pair;
      credit = pair + 1;
    } else if (money.length > 0) {
      amount = money[0]!;
    }
  }

  const used = new Set([date, ...(split ? [debit, credit] : [amount])]);
  let description = named(
    header.map((h, i) => (used.has(i) ? '' : h)),
    [/^(transaction )?descriptions?$/, /description|narration|particulars/, /merchant|payee|^name$/, /details|remarks/, /memo|reference|^transaction$/],
    NOT_A_DESCRIPTION,
  );
  const wordy = (i: number) => values[i]!.reduce((n, v) => n + (/[A-Za-z]{2}/.test(v) ? v.length : 0), 0);
  if (description < 0 || (data.length > 0 && wordy(description) === 0)) {
    const free = all.filter((i) => !used.has(i));
    description = [...free].sort((a, b) => wordy(b) - wordy(a))[0] ?? all.find((i) => i !== date) ?? 0;
  }

  return {
    date: Math.max(date, 0),
    description: Math.max(description, 0),
    amount: split ? null : Math.max(amount, 0),
    debit: split ? debit : null,
    credit: split ? credit : null,
    negativeIsSpend: split ? true : guessSign(columns, data, Math.max(amount, 0)),
    dateOrder: readDateOrder(date >= 0 ? values[date]! : []).order,
  };
}

/** Is money out shown as a negative number in this amount column? */
function guessSign(columns: number, data: readonly string[][], amount: number): boolean {
  const cells = data.map((r) => r[amount] ?? '');
  // "12.00 DR" / "12.00 CR" say it themselves.
  if (cells.some((c) => /\d\s*(CR|DR)\.?$/i.test(c.trim()))) return false;
  const words = directionColumn(columns, data);
  if (words >= 0) {
    const signed = data.map((r) => ({ out: DEBIT_WORD.test((r[words] ?? '').trim()), n: parseStatementAmount(r[amount] ?? '') ?? 0 })).filter((x) => x.n !== 0);
    const agree = signed.filter((x) => x.out === x.n < 0).length;
    return agree * 2 >= signed.length;
  }
  const numbers = cells.map((c) => parseStatementAmount(c)).filter((n): n is number => n != null);
  // Mostly positive numbers: the bank shows purchases as positive (typical for cards).
  return numbers.filter((n) => n < 0).length * 2 >= numbers.length;
}

/**
 * Some banks print every amount without a sign and say Debit or Credit in a
 * column of its own. Give those amounts a sign (money out is negative), so one
 * amount column is enough to read the file.
 */
export function signByDirection(header: string[], data: string[][]): string[][] {
  const words = directionColumn(header.length, data);
  if (words < 0) return data;
  const map = guessMapping(header, data);
  if (map.amount == null) return data;
  const col = map.amount;
  const cells = data.map((r) => r[col] ?? '');
  if (cells.some((c) => (parseStatementAmount(c) ?? 0) < 0 || /(CR|DR)\.?$/i.test(c.trim()))) return data;
  return data.map((r) => (DEBIT_WORD.test((r[words] ?? '').trim()) && parseStatementAmount(r[col] ?? '') ? r.map((c, i) => (i === col ? `-${c.replace(/^\+/, '')}` : c)) : r));
}

/** The decimal mark of the amounts in a file. */
export function amountMark(data: string[][], map: CsvMapping): DecimalMark {
  return decimalMark([map.amount, map.debit, map.credit].flatMap((c) => (c == null ? [] : columnOf(data, c))));
}

export interface CsvConversion {
  rows: StatementRow[];
  /** 1-based data row numbers that could not be read (bad date or amount). */
  skipped: number[];
}

export function csvToRows(data: string[][], map: CsvMapping, mark: DecimalMark = amountMark(data, map)): CsvConversion {
  const rows: StatementRow[] = [];
  const skipped: number[] = [];
  data.forEach((r, i) => {
    const date = parseStatementDate(r[map.date] ?? '', map.dateOrder);
    const description = (r[map.description] ?? '').trim() || 'Statement entry';
    let signedSpend: number | null = null; // > 0 money out, < 0 money in
    if (map.amount != null) {
      const v = parseStatementAmount(r[map.amount] ?? '', mark);
      if (v != null) signedSpend = map.negativeIsSpend ? -v : v;
    } else {
      const out = parseStatementAmount(r[map.debit ?? -1] ?? '', mark);
      const inn = parseStatementAmount(r[map.credit ?? -1] ?? '', mark);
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
  return !first.some(isDateCell);
}

const HEADER_WORD = /date|description|narration|particulars|details|payee|merchant|amount|debit|credit|withdraw|deposit|balance|funds|account|transaction|memo|remarks|cad\$|usd\$/i;

export interface CsvTable {
  header: string[];
  data: string[][];
  /** False when the file has no row of column names; `header` then holds "Column 1", ... */
  hasHeader: boolean;
  /** Lines above the table ("Account: ...", "Statement period ..."). */
  preamble: string[][];
}

/** Find the table in a file that may start with a few lines about the account. */
export function findTable(rows: string[][]): CsvTable {
  const first = rows.findIndex((r) => r.length >= 2 && r.some(isDateCell) && r.some(isMoneyCell));
  const limit = first < 0 ? Math.min(rows.length, 40) : first;
  let at = -1;
  for (let i = limit - 1; i >= 0 && at < 0; i -= 1) {
    const cells = rows[i]!.filter(Boolean);
    const words = cells.filter((c) => c.length <= 60 && HEADER_WORD.test(c)).length;
    if (cells.length >= 2 && words >= 2 && looksLikeHeader(rows[i]!)) at = i;
  }
  // Names nobody has thought of: the line right above the first transaction, when it is as wide.
  if (at < 0 && first > 0 && looksLikeHeader(rows[first - 1]!) && rows[first - 1]!.filter(Boolean).length >= 2 && Math.abs(rows[first - 1]!.length - rows[first]!.length) <= 1) {
    at = first - 1;
  }
  if (at < 0 && first < 0 && rows[0] && looksLikeHeader(rows[0])) at = 0;
  if (at >= 0) return { header: rows[at]!, data: rows.slice(at + 1), hasHeader: true, preamble: rows.slice(0, at) };
  const from = Math.max(first, 0);
  const data = rows.slice(from);
  const width = Math.max(0, ...data.slice(0, 200).map((r) => r.length));
  return { header: Array.from({ length: width }, (_, i) => `Column ${i + 1}`), data, hasHeader: false, preamble: rows.slice(0, from) };
}
