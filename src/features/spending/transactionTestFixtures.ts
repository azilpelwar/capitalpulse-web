/** Obviously fake transactions for tests. No real merchants, accounts or amounts. */
import type { SpendingTransactionItem, TransactionList } from '@/features/spending/transactionContract';

export function makeTransaction(overrides: Partial<SpendingTransactionItem> = {}): SpendingTransactionItem {
  return {
    id: 'tx1',
    date: '2026-12-10',
    merchant: 'Example Cafe',
    description: 'EXAMPLE CAFE #0001 SAMPLE CITY',
    amount: 42.1,
    currency: 'CAD',
    direction: 'out',
    countsAs: 'spending',
    reason: 'default',
    category: 'dining',
    cardId: 'ba_1',
    cardLabel: 'Example Bank ••1111',
    pending: false,
    source: 'plaid',
    pairedWith: null,
    namesPayee: true,
    ...overrides,
  };
}

export function makeTransactions(rows: SpendingTransactionItem[] = [makeTransaction()], overrides: Partial<TransactionList> = {}): TransactionList {
  const count = (kind: string) => rows.filter((tx) => tx.countsAs === kind).length;
  return {
    currency: 'CAD',
    page: 1,
    pageSize: 50,
    total: rows.length,
    counts: {
      all: rows.length,
      spending: count('spending') + count('refund'),
      income: count('income'),
      transfer: count('transfer'),
      investment: count('investment'),
      unsure: count('unsure'),
    },
    totals: { spending: 42.1, income: 0 },
    unconverted: 0,
    accounts: [
      { id: 'ba_1', label: 'Example Bank ••1111' },
      { id: 'ba_2', label: 'Sample Card ••2222' },
    ],
    transactions: rows,
    ...overrides,
  };
}
