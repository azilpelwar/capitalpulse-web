/** Plain words for the import screens. */
import type { AccountKind, ImportAccount, StatementGap, Treatment } from './contract';

/** How each treatment is counted, said the way the help article says it. */
export const HOW_IT_COUNTS: Record<Treatment, string> = {
  bank: 'Money out counts as spending and money in as income. Moves between your own accounts are transfers.',
  card: 'Purchases count as spending. Payments to the card are transfers, not spending.',
  credit_line:
    'Interest, fees and anything paid straight from it count as spending. Money you move to your own accounts is not income, and repayments are not spending.',
  loan: 'Nothing is added. The payment already counts once, when it leaves your chequing account.',
  investment:
    'Not spending or income, so nothing is added. Holdings are not read from statements; use a broker connection or add them on Holdings.',
  none: 'This is not a bank or card statement, so nothing is imported.',
};

/** Kinds whose statements add transactions. */
export const IMPORTED_TREATMENTS: readonly Treatment[] = ['bank', 'card', 'credit_line'];

const FILE_ERRORS: Record<string, string> = {
  NOT_STATEMENT: 'Not a bank or card statement. Nothing was imported from it.',
  NO_TRANSACTIONS: 'No transactions were found in this file.',
  READ_FAILED: "This file couldn't be read. Try a CSV export instead.",
  TOO_LONG: 'Too many transactions to read at once. Upload one statement period at a time, or use a CSV export.',
  START_FAILED: "This file couldn't be queued. Remove it and add it again.",
};

export function fileErrorText(code: string | null): string {
  return (code && FILE_ERRORS[code]) || "This file couldn't be read.";
}

export function kindLabel(kind: string | null, kinds: readonly AccountKind[]): string {
  if (!kind) return 'Kind not clear';
  return kinds.find((k) => k.kind === kind)?.label ?? kind.replace(/_/g, ' ');
}

/** "20 Mar 2026" from YYYY-MM-DD, with no time zone shift. */
export function formatDay(day: string): string {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return day;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-CA', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function formatRange(from: string, to: string): string {
  return from === to ? formatDay(from) : `${formatDay(from)} to ${formatDay(to)}`;
}

export function gapsText(gaps: readonly StatementGap[]): string {
  return gaps.map((g) => formatRange(g.from, g.to)).join('; ');
}

export function accountTitle(a: Pick<ImportAccount, 'bankName' | 'last4'>): string {
  const bank = a.bankName ?? 'Bank not clear';
  return a.last4 ? `${bank} ••${a.last4}` : bank;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`;

/** "today at 6:30 p.m." style time for when a waiting file is read, in the user's own time zone. */
export function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'later';
  return d.toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
