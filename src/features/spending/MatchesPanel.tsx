import { useState } from 'react';
import type { MatchDecision, MatchSide, SpendingMatch } from '@/features/spending/contract';
import { formatMoney, formatShortDate } from '@/features/spending/format';

interface MatchesPanelProps {
  matched: readonly SpendingMatch[];
  onDecide: (match: SpendingMatch, decision: MatchDecision) => Promise<void>;
}

const MATCHED_AS: Record<SpendingMatch['type'], string> = {
  duplicate: 'Same transaction, counted once',
  dropped: 'Alert that never reached the account, not counted',
  card_payment: 'Card payment, not counted',
  transfer: 'Move between your accounts, not counted',
};

const BUTTON = 'min-h-10 min-w-10 shrink-0 text-xs font-medium text-cp-accent hover:opacity-80 disabled:opacity-50';

function Side({ side }: { side: MatchSide }) {
  return (
    <span className="mt-1 block break-words sm:mt-0">
      <span className="text-cp-text">{side.description || 'No description'}</span>{' '}
      <span className="block text-xs text-cp-muted sm:inline">
        {formatShortDate(side.date)} · {side.account}
      </span>
    </span>
  );
}

/** What was matched, by the app or by the user, each with an Undo. */
export function MatchesPanel({ matched, onDecide }: MatchesPanelProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const undo = async (match: SpendingMatch) => {
    setSaving(true);
    setError(null);
    try {
      await onDecide(match, 'separate');
    } catch {
      setError("Couldn't save your answer. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="matches">
      {error ? (
        <p role="alert" className="mb-3 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
      <details>
        <summary className="cursor-pointer py-2.5 text-sm font-medium text-cp-accent">
          Matched automatically or by you ({matched.length})
        </summary>
        <ul className="m-0 max-h-96 list-none divide-y divide-cp-border overflow-y-auto p-0" aria-label="Matched">
          {matched.map((match) => (
            <li key={`${match.a.id}|${match.b?.id ?? ''}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
              <span className="min-w-0 flex-1 basis-60">
                <span className="block text-xs text-cp-muted">{MATCHED_AS[match.type]}</span>
                <Side side={match.a} />
                {match.b ? <Side side={match.b} /> : null}
              </span>
              <span className="shrink-0 tabular-nums text-cp-text">{formatMoney(match.amount, match.currency)}</span>
              <button
                type="button"
                disabled={saving}
                onClick={() => void undo(match)}
                aria-label={`Undo match for ${match.a.description || 'this transaction'}`}
                className={BUTTON}
              >
                Undo
              </button>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
