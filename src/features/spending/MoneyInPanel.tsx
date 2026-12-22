import { formatMoney, formatShortDate } from '@/features/spending/format';
import type { MoneyInView } from '@/features/spending/spendingView';
import { formatCurrencyCode } from '@/utils/labels';

/** Deposits and other money in. Shown apart from spend; never subtracted from it. */
export function MoneyInPanel({ moneyIn, currency }: { moneyIn: MoneyInView; currency: string }) {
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
      {rows.length > 0 ? (
        <ul className="m-0 list-none divide-y divide-cp-border p-0" aria-label="Money in">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="w-14 shrink-0 text-xs text-cp-muted">{formatShortDate(r.date)}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-cp-text">{r.description || 'Deposit'}</span>
                <span className="block truncate text-xs text-cp-muted">{r.accountLabel}</span>
              </span>
              <span className="shrink-0 tabular-nums text-cp-gain">{formatMoney(r.amount, r.currency)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
