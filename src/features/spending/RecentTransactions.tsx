import { useState } from 'react';
import type { SpendingCategory, SpendingTransaction } from '@/features/spending/contract';
import { CATEGORY_META, SPENDING_CATEGORIES, isSpendingCategory } from '@/features/spending/categories';
import { formatMoney, formatShortDate } from '@/features/spending/format';

const SOURCE_LABEL = { plaid: 'Plaid', gmail: 'Email', statement: 'Statement', shortcut: 'Phone' } as const;
const SOURCE_TITLE = {
  plaid: 'From Plaid',
  gmail: 'From a bank alert email',
  statement: 'From an imported statement',
  shortcut: 'From your iPhone (Apple Pay or a bank text)',
} as const;

interface RecentTransactionsProps {
  transactions: SpendingTransaction[];
  currency: string;
  /** Re-categorise every transaction from this merchant. Rejects on failure. */
  onCategoryChange: (merchant: string, category: SpendingCategory) => Promise<void>;
}

export function RecentTransactions({ transactions, currency, onCategoryChange }: RecentTransactionsProps) {
  const [savingMerchant, setSavingMerchant] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (transactions.length === 0) {
    return <p className="text-sm text-cp-muted">No recent card purchases.</p>;
  }

  const handleChange = async (merchant: string, value: string) => {
    if (!isSpendingCategory(value)) return;
    setSavingMerchant(merchant);
    setError(null);
    try {
      await onCategoryChange(merchant, value);
    } catch {
      setError(`Couldn't update the category for ${merchant}. Try again.`);
    } finally {
      setSavingMerchant(null);
    }
  };

  return (
    <div>
      {error ? (
        <p role="alert" className="mb-3 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
      <ul className="divide-y divide-cp-border" aria-label="Recent purchases">
        {transactions.map((tx) => {
          const refund = tx.amount < 0;
          return (
            <li key={tx.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm text-cp-text truncate">
                  {tx.merchant}
                  {tx.pending ? (
                    <span className="ml-2 text-[11px] font-medium uppercase tracking-[0.06em] text-cp-muted">
                      Pending
                    </span>
                  ) : null}
                </div>
                <div className="text-xs text-cp-muted">
                  {formatShortDate(tx.date)} · {tx.cardLabel}
                  {tx.source !== 'plaid' ? (
                    <span
                      className="ml-2 rounded border border-cp-border px-1 py-px text-[10px] uppercase tracking-[0.06em]"
                      title={SOURCE_TITLE[tx.source]}
                    >
                      {SOURCE_LABEL[tx.source]}
                    </span>
                  ) : null}
                </div>
              </div>
              <label className="sr-only" htmlFor={`cat-${tx.id}`}>
                Category for {tx.merchant}
              </label>
              <select
                id={`cat-${tx.id}`}
                value={tx.category}
                disabled={savingMerchant !== null}
                onChange={(e) => void handleChange(tx.merchant, e.target.value)}
                className="text-sm rounded-cp border border-cp-border py-1.5 pl-2 pr-8"
              >
                {SPENDING_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_META[c].label}
                  </option>
                ))}
              </select>
              <div
                className={`min-w-[6rem] whitespace-nowrap text-right text-sm font-medium tabular-nums ${
                  refund ? 'text-cp-gain' : 'text-cp-text'
                }`}
              >
                {refund ? `Refund ${formatMoney(Math.abs(tx.amount), currency)}` : formatMoney(tx.amount, currency)}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
