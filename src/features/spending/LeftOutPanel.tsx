import { useState } from 'react';
import type { LeftOutPayee, TreatAs } from '@/features/spending/contract';
import { formatMoney, formatShortDate } from '@/features/spending/format';

interface LeftOutPanelProps {
  payees: readonly LeftOutPayee[];
  onMark: (payee: string, direction: LeftOutPayee['direction'], treatAs: TreatAs) => Promise<void>;
}

/** Transfers and payees that count as neither spending nor income, with a way to count them. */
export function LeftOutPanel({ payees, onMark }: LeftOutPanelProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const count = async (p: LeftOutPayee) => {
    setSaving(true);
    setError(null);
    try {
      await onMark(p.payee, p.direction, 'count');
    } catch {
      setError(`Couldn't update ${p.payee}. Try again.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="left-out">
      <p className="m-0 mb-3 text-xs text-cp-muted">
        All dates. Transfers with no match in your accounts, and payees you marked. Counting one applies to all its past and
        later transactions.
      </p>
      {error ? (
        <p role="alert" className="mb-3 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
      <ul className="m-0 max-h-96 list-none divide-y divide-cp-border overflow-y-auto p-0" aria-label="Not counted">
        {payees.map((p) => (
          <li key={`${p.direction}|${p.currency}|${p.payee}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block break-words text-cp-text">{p.payee}</span>
              <span className="block text-xs text-cp-muted">
                {p.count} {p.direction === 'debit' ? 'out' : 'in'}, last {formatShortDate(p.lastDate)}
              </span>
            </span>
            <span className="shrink-0 tabular-nums text-cp-text">{formatMoney(p.total, p.currency)}</span>
            <button
              type="button"
              disabled={saving}
              onClick={() => void count(p)}
              aria-label={`Count ${p.payee} as ${p.direction === 'debit' ? 'spending' : 'income'}`}
              className="min-h-10 shrink-0 text-xs font-medium text-cp-accent hover:opacity-80 disabled:opacity-50"
            >
              {p.direction === 'debit' ? 'Count as spending' : 'Count as income'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
