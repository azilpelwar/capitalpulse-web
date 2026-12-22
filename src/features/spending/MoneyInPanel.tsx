import { useState } from 'react';
import { formatMoney, formatShortDate } from '@/features/spending/format';
import type { MoneyInView } from '@/features/spending/spendingView';
import { formatCurrencyCode } from '@/utils/labels';

/** Deposits and other money in. Shown apart from spend; never subtracted from it. */
export function MoneyInPanel({
  moneyIn,
  currency,
  onNotIncome,
  onRefund,
}: {
  moneyIn: MoneyInView;
  currency: string;
  /** Leave this sender out of money in. Hides "Not income" when absent. */
  onNotIncome?: (payee: string) => Promise<void>;
  /** Take this sender's money off spending. Hides "Refund" when absent. */
  onRefund?: (payee: string) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mark = async (payee: string, save: (payee: string) => Promise<void>) => {
    setSaving(true);
    setError(null);
    try {
      await save(payee);
    } catch {
      setError(`Couldn't update ${payee}. Try again.`);
    } finally {
      setSaving(false);
    }
  };
  const rows = moneyIn.rows.slice(0, 10);
  return (
    <div data-testid="money-in">
      <p className="m-0 text-2xl font-medium text-cp-text tabular-nums">{formatMoney(moneyIn.total, currency)}</p>
      <p className="m-0 mb-3 mt-1 text-xs text-cp-muted">
        {moneyIn.count} deposit(s) in this period. Transfers between your own accounts and card payments are left out,
        and none of this is subtracted from spending.
        {moneyIn.otherCurrencies.length > 0
          ? ` Also: ${moneyIn.otherCurrencies
              .map((o) => `${formatMoney(o.total, o.currency)} ${formatCurrencyCode(o.currency)}`)
              .join(', ')}.`
          : ''}
      </p>
      {error ? (
        <p role="alert" className="mb-3 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
      {rows.length > 0 ? (
        <ul className="m-0 list-none divide-y divide-cp-border p-0" aria-label="Money in">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 py-2 text-sm">
              <span className="w-14 shrink-0 text-xs text-cp-muted">{formatShortDate(r.date)}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-cp-text">{r.description || 'Deposit'}</span>
                <span className="block truncate text-xs text-cp-muted">{r.accountLabel}</span>
              </span>
              <span className="shrink-0 tabular-nums text-cp-gain">{formatMoney(r.amount, r.currency)}</span>
              {r.description && (onRefund || onNotIncome) ? (
                <span className="flex basis-full justify-end gap-4 sm:basis-auto sm:gap-3">
                  {onRefund ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void mark(r.description, onRefund)}
                      aria-label={`${r.description} is a refund`}
                      className="min-h-10 shrink-0 text-xs font-medium text-cp-accent hover:opacity-80 disabled:opacity-50"
                    >
                      Refund
                    </button>
                  ) : null}
                  {onNotIncome ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void mark(r.description, onNotIncome)}
                      aria-label={`${r.description} is not income`}
                      className="min-h-10 shrink-0 text-xs font-medium text-cp-accent hover:opacity-80 disabled:opacity-50"
                    >
                      Not income
                    </button>
                  ) : null}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
