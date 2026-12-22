import { formatCurrency } from '@/utils/formatters';
import type { SpendingAccount } from './contract';

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, 1).toLocaleDateString('en-CA', { month: 'short', year: 'numeric' });
}

/** What is imported per account, and what still needs a file or a look. */
export function StatementReview({ accounts }: { accounts: SpendingAccount[] }) {
  const reviewed = accounts.flatMap((a) => (a.statement ? [{ account: a, review: a.statement }] : []));
  if (reviewed.length === 0) return null;
  const anyUnpaired = reviewed.some(({ review }) => review.unpaired.count > 0);
  return (
    <div className="mt-4" data-testid="statement-review">
      <h3 className="text-sm font-medium text-cp-text">Your imported accounts</h3>
      <ul className="mt-2 divide-y divide-cp-border">
        {reviewed.map(({ account: a, review: r }) => (
          <li key={a.id} className="py-2 text-xs text-cp-muted">
            <p className="flex flex-wrap justify-between gap-2 text-sm text-cp-text">
              <span>
                {a.name ?? a.institution}
                {a.last4 ? ` ••${a.last4}` : ''}
              </span>
              <span className="tabular-nums text-cp-muted">
                {r.from} to {r.to}
              </span>
            </p>
            <p className="mt-0.5">
              {r.refunds.count} refund(s), {formatCurrency(r.refunds.amount, a.currency)}. {r.paired} card payment(s) or
              transfer(s) matched.
            </p>
            {r.unpaired.count > 0 ? (
              <p className="mt-0.5 text-cp-text">
                {r.unpaired.count} transfer(s) out, {formatCurrency(r.unpaired.amount, a.currency)}, are not counted.
              </p>
            ) : null}
            {r.emptyMonths.length > 0 ? (
              <p className="mt-0.5 text-cp-text">No transactions in {r.emptyMonths.map(monthLabel).join(', ')}.</p>
            ) : null}
          </li>
        ))}
      </ul>
      {anyUnpaired ? (
        <p className="mt-1 text-xs text-cp-muted">
          Transfers with no match in your accounts are not counted as spending. Import the card or account they went to and
          they are matched, or count a payee under Not counted on the Spending page.
        </p>
      ) : null}
    </div>
  );
}
