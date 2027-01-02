/** Words for how a transaction counts, why, and what it can be changed to. */
import type { AppIconName } from '@/design/Icons';
import type { TreatAs } from '@/features/spending/contract';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { formatMoney } from '@/features/spending/format';
import type { CountsAs, SpendingTransactionItem, TransactionType } from '@/features/spending/transactionContract';

export const COUNTS_AS_LABEL: Record<CountsAs, string> = {
  spending: 'Spending',
  refund: 'Refund',
  income: 'Income',
  transfer: 'Transfer',
  investment: 'Investment',
  unsure: 'Not sure',
};

/** What stands in for a category where a transaction has none. None is also a category's icon. */
export const COUNTS_AS_ICON: Record<Exclude<CountsAs, 'spending' | 'refund'>, AppIconName> = {
  income: 'income',
  transfer: 'exchange',
  investment: 'holdings',
  unsure: 'question',
};

export const TYPE_LABEL: Record<TransactionType, string> = {
  all: 'All',
  spending: 'Spending',
  income: 'Income',
  transfer: 'Transfers',
  investment: 'Investments',
  unsure: 'Not sure',
};

const GENERAL: Record<CountsAs, string> = {
  spending: 'Money paid to a shop, a bill or a person counts as spending.',
  refund: 'Money back for something you paid. It lowers your spending.',
  income: 'Money you earned or were given, such as pay or interest.',
  transfer: 'Money between your own accounts, or a card payment. It is neither spending nor income.',
  investment: 'Money in your own investments is still yours, so it is neither spending nor income.',
  unsure: 'Nothing says what this was, so it is not counted yet.',
};

const BY_REASON: Record<string, string> = {
  card_payment: 'This pays a card. The purchases on the card are what count.',
  own_name: 'It carries your own name, so it is taken as a move between your own accounts.',
  investing: 'It names a fund or a broker. Money in your own investments is still yours, so it is not counted.',
  transfer_in: 'The bank calls it a transfer, so it is not counted as income. If it was pay or a payback, change it here.',
  people_off: 'You chose not to count payments to people.',
  account_kind: 'This moves money on a card or a loan. Nothing was bought.',
  unknown_transfer: 'None of your other accounts has the other half, and there is no name to go by. It is not counted yet.',
  unknown_card: "It pays a card that isn't among your accounts, so its purchases can't be seen. It is not counted yet.",
};

/** One sentence on why it counts the way it does. */
export function whyItCounts(tx: Pick<SpendingTransactionItem, 'countsAs' | 'reason' | 'pairedWith'>): string {
  if (tx.reason === 'matched') {
    const other = tx.pairedWith?.cardLabel;
    return other
      ? `Matched with the other half on ${other}, so it is money moving between your own accounts.`
      : 'Matched with the other half on another of your accounts.';
  }
  if (tx.reason === 'you') return `You chose this. ${GENERAL[tx.countsAs]}`;
  return BY_REASON[tx.reason] ?? GENERAL[tx.countsAs];
}

export interface CountChoice {
  countsAs: CountsAs;
  treatAs: TreatAs;
  label: string;
}

const OUT: CountChoice[] = [
  { countsAs: 'spending', treatAs: 'count', label: 'Spending' },
  { countsAs: 'transfer', treatAs: 'leave_out', label: 'My own account' },
  { countsAs: 'investment', treatAs: 'investment', label: 'Investment' },
];
const IN: CountChoice[] = [
  { countsAs: 'income', treatAs: 'count', label: 'Income' },
  { countsAs: 'refund', treatAs: 'refund', label: 'Refund' },
  { countsAs: 'transfer', treatAs: 'leave_out', label: 'My own account' },
  { countsAs: 'investment', treatAs: 'investment', label: 'Investment' },
];

export const countChoices = (direction: 'out' | 'in'): readonly CountChoice[] => (direction === 'out' ? OUT : IN);

type Counted = Pick<SpendingTransactionItem, 'countsAs'>;
/** In the spending or the income total. */
export const isCounted = (tx: Counted) => tx.countsAs === 'spending' || tx.countsAs === 'refund' || tx.countsAs === 'income';
export const hasCategory = (tx: Counted) => tx.countsAs === 'spending' || tx.countsAs === 'refund';

/** The category of a transaction, or what it counts as when it has none. */
export function kindLabel(tx: Pick<SpendingTransactionItem, 'countsAs' | 'category'>, visuals: CategoryVisuals): string {
  return hasCategory(tx) ? visuals.label(tx.category) : COUNTS_AS_LABEL[tx.countsAs];
}

export function signedAmount(tx: SpendingTransactionItem): string {
  return formatMoney(tx.amount, tx.currency, { signed: tx.direction === 'in' });
}

export const TREAT_AS_WORDS: Record<TreatAs, string> = {
  count: 'Counted',
  leave_out: 'My own account',
  refund: 'Refund',
  investment: 'Investment',
};

/** Which transactions a change to `picked` reaches; the server decides, this is what shows meanwhile. */
export function changeCovers(picked: readonly SpendingTransactionItem[], applyTo: 'one' | 'all') {
  const name = (tx: SpendingTransactionItem) => `${tx.direction}|${tx.merchant}`;
  const ids = new Set(picked.map((tx) => tx.id));
  const names = new Set(applyTo === 'all' ? picked.filter((tx) => tx.namesPayee).map(name) : []);
  return (tx: SpendingTransactionItem) => ids.has(tx.id) || names.has(name(tx));
}

/** The transaction as it is after a change. */
export function withChange(tx: SpendingTransactionItem, category: string | undefined, treatAs: TreatAs | undefined): SpendingTransactionItem {
  if (tx.pairedWith) return tx;
  const choice = treatAs ? countChoices(tx.direction).find((c) => c.treatAs === treatAs) : undefined;
  const next = choice ? { ...tx, countsAs: choice.countsAs, reason: 'you' } : tx;
  return category && hasCategory(next) ? { ...next, category } : next;
}
