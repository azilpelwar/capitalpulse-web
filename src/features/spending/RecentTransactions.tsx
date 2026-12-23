import { useState, type FormEvent } from 'react';
import type { CategoryKey, CustomCategory, LeftOutPayee, SpendingTransaction } from '@/features/spending/contract';
import {
  CATEGORY_META,
  NEW_CATEGORY_VALUE,
  SPENDING_CATEGORIES,
  isKnownCategory,
} from '@/features/spending/categories';
import { displayMerchant, formatMoney, formatShortDate } from '@/features/spending/format';
import { PurchasesEmptyText, TxCardLabel, TxCategoryIcon, TxDayHeading } from '@/features/spending/PurchaseRowParts';

const NOT_SPENDING_VALUE = '__not_spending__';
const NOT_TRANSACTION_VALUE = '__not_transaction__';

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
  onCategoryChange: (merchant: string, category: CategoryKey) => Promise<void>;
  /** Leave this payee out of spending. Hides "Not spending" when absent. */
  onNotSpending?: (merchant: string, direction: LeftOutPayee['direction']) => Promise<void>;
  /** The user's own categories, listed after the built-in ones. */
  customCategories?: readonly CustomCategory[];
  /** Add a category; resolves to it, rejects with a user-facing message. Hides "New category" when absent. */
  onCreateCategory?: (label: string) => Promise<CustomCategory>;
  /** Remove a purchase read from a bank alert email (shown on email rows only). Rejects on failure. */
  onNotTransaction?: (transactionId: string) => Promise<void>;
}

export function RecentTransactions({
  transactions,
  currency,
  onCategoryChange,
  onNotSpending,
  customCategories = [],
  onCreateCategory,
  onNotTransaction,
}: RecentTransactionsProps) {
  const [savingMerchant, setSavingMerchant] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Row whose "New category" form is open. */
  const [creatingFor, setCreatingFor] = useState<{ txId: string; merchant: string } | null>(null);
  const [newLabel, setNewLabel] = useState('');

  if (transactions.length === 0) {
    return (
      <p className="text-sm text-cp-muted">
        <PurchasesEmptyText />
      </p>
    );
  }

  const handleChange = async ({ id: txId, merchant, amount }: SpendingTransaction, value: string) => {
    if (value === NEW_CATEGORY_VALUE) {
      setError(null);
      setNewLabel('');
      setCreatingFor({ txId, merchant });
      return;
    }
    if (value === NOT_TRANSACTION_VALUE) {
      if (!onNotTransaction) return;
      setSavingMerchant(merchant);
      setError(null);
      try {
        await onNotTransaction(txId);
      } catch {
        setError(`Couldn't remove this purchase from ${merchant}. Try again.`);
      } finally {
        setSavingMerchant(null);
      }
      return;
    }
    const leaveOut = value === NOT_SPENDING_VALUE ? onNotSpending : undefined;
    if (!leaveOut && !isKnownCategory(value, customCategories)) return;
    setSavingMerchant(merchant);
    setError(null);
    try {
      if (leaveOut) await leaveOut(merchant, amount < 0 ? 'credit' : 'debit');
      else await onCategoryChange(merchant, value as CategoryKey);
    } catch {
      setError(`Couldn't update the category for ${merchant}. Try again.`);
    } finally {
      setSavingMerchant(null);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!creatingFor || !onCreateCategory) return;
    const label = newLabel.trim();
    if (!label) return;
    const { merchant } = creatingFor;
    setSavingMerchant(merchant);
    setError(null);
    let created: CustomCategory;
    try {
      created = await onCreateCategory(label);
    } catch (err) {
      // onCreateCategory rejects with a message meant for the user.
      setError(err instanceof Error && err.message ? err.message : `Couldn't add "${label}". Try again.`);
      setSavingMerchant(null);
      return;
    }
    setCreatingFor(null);
    try {
      await onCategoryChange(merchant, created.key);
    } catch {
      setError(`Added ${created.label}, but couldn't use it for ${merchant}. Pick it from the list.`);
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
        {transactions.map((tx, index) => {
          const refund = tx.amount < 0;
          // Phone: name and amount share the first line, the category picker sits under the name.
          return (
            <li
              key={tx.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 [&>form]:order-4 [&>select]:order-3 [&>select]:ml-11 [&>select]:min-h-10 [&>select]:max-w-[calc(100%-2.75rem)] sm:[&>select]:order-none sm:[&>select]:ml-0"
            >
              <TxDayHeading date={tx.date} previousDate={transactions[index - 1]?.date} />
              <TxCategoryIcon category={tx.category} />
              <div className="min-w-0 flex-1 basis-[40%] sm:basis-0">
                <div className="text-sm text-cp-text truncate">
                  {displayMerchant(tx.merchant)}
                  {tx.pending ? (
                    <span className="ml-2 text-[11px] font-medium uppercase tracking-[0.06em] text-cp-muted">
                      Pending
                    </span>
                  ) : null}
                </div>
                <div className="text-xs text-cp-muted">
                  {formatShortDate(tx.date)} · <TxCardLabel label={tx.cardLabel} />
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
                onChange={(e) => void handleChange(tx, e.target.value)}
                className="text-sm rounded-cp border border-cp-border py-1.5 pl-2 pr-8"
              >
                {SPENDING_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_META[c].label}
                  </option>
                ))}
                {customCategories.length > 0 ? (
                  <optgroup label="Your categories">
                    {customCategories.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {onNotSpending ? (
                  <option value={NOT_SPENDING_VALUE}>
                    {refund ? 'Not a refund (payment or transfer)' : 'Not spending (own transfer)'}
                  </option>
                ) : null}
                {onNotTransaction && tx.source === 'gmail' ? (
                  <option value={NOT_TRANSACTION_VALUE}>Not a transaction (remove this one)</option>
                ) : null}
                {onCreateCategory ? <option value={NEW_CATEGORY_VALUE}>+ New category…</option> : null}
              </select>
              <div
                className={`order-2 min-w-[5rem] whitespace-nowrap text-right text-sm font-medium tabular-nums sm:order-none sm:min-w-[6rem] ${
                  refund ? 'text-cp-gain' : 'text-cp-text'
                }`}
              >
                {refund ? `Refund ${formatMoney(Math.abs(tx.amount), currency)}` : formatMoney(tx.amount, currency)}
              </div>
              {creatingFor?.txId === tx.id ? (
                <form
                  className="flex w-full flex-wrap items-center justify-end gap-2"
                  onSubmit={(e) => void handleCreate(e)}
                  aria-label={`New category for ${tx.merchant}`}
                >
                  <label className="sr-only" htmlFor={`newcat-${tx.id}`}>
                    New category name
                  </label>
                  <input
                    id={`newcat-${tx.id}`}
                    autoFocus
                    maxLength={40}
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="e.g. Car & parking"
                    className="text-sm rounded-cp border border-cp-border bg-cp-card px-2 py-1.5"
                  />
                  <button
                    type="submit"
                    disabled={savingMerchant !== null || newLabel.trim().length === 0}
                    className="text-sm font-medium text-cp-accent hover:opacity-80 disabled:opacity-50"
                  >
                    Add and use
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatingFor(null)}
                    className="text-sm text-cp-muted hover:opacity-80"
                  >
                    Cancel
                  </button>
                </form>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
