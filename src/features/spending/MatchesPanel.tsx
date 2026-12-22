import { useState } from 'react';
import type { MatchDecision, MatchSide, SpendingMatch, SpendingMatches } from '@/features/spending/contract';
import { formatMoney, formatShortDate } from '@/features/spending/format';

interface MatchesPanelProps {
  matches: SpendingMatches;
  onDecide: (match: SpendingMatch, decision: MatchDecision) => Promise<void>;
}

const MATCHED_AS: Record<SpendingMatch['type'], string> = {
  duplicate: 'Same transaction, counted once',
  dropped: 'Alert that never reached the account, not counted',
  card_payment: 'Card payment, not counted',
  transfer: 'Move between your accounts, not counted',
};

const QUESTION: Record<SpendingMatch['type'], string> = {
  duplicate: 'The same transaction?',
  dropped: 'Never charged?',
  card_payment: 'Did this pay your card?',
  transfer: 'A move between your own accounts?',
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

/** What was matched automatically, each with an Undo, and the pairs only the user can settle. */
export function MatchesPanel({ matches, onDecide }: MatchesPanelProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const decide = async (match: SpendingMatch, decision: MatchDecision) => {
    setSaving(true);
    setError(null);
    try {
      await onDecide(match, decision);
    } catch {
      setError("Couldn't save your answer. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const row = (match: SpendingMatch, asking: boolean) => {
    const name = match.a.description || 'this transaction';
    return (
      <li key={`${match.a.id}|${match.b?.id ?? ''}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
        <span className="min-w-0 flex-1 basis-60">
          <span className="block text-xs text-cp-muted">{asking ? QUESTION[match.type] : MATCHED_AS[match.type]}</span>
          <Side side={match.a} />
          {match.b ? <Side side={match.b} /> : null}
        </span>
        <span className="shrink-0 tabular-nums text-cp-text">{formatMoney(match.amount, match.currency)}</span>
        {asking ? (
          <button type="button" disabled={saving} onClick={() => void decide(match, 'same')} aria-label={`Yes, match ${name}`} className={BUTTON}>
            Yes
          </button>
        ) : null}
        <button
          type="button"
          disabled={saving}
          onClick={() => void decide(match, 'separate')}
          aria-label={asking ? `No, keep ${name} separate` : `Undo match for ${name}`}
          className={BUTTON}
        >
          {asking ? 'No' : 'Undo'}
        </button>
      </li>
    );
  };

  return (
    <div data-testid="matches">
      {error ? (
        <p role="alert" className="mb-3 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
      {matches.suggested.length > 0 ? (
        <>
          <p className="m-0 mb-1 text-xs text-cp-muted">
            The amounts and dates fit, but that could be chance. Until you answer, both count as they are. Your answer also
            guides later matches.
          </p>
          <ul className="m-0 mb-3 max-h-96 list-none divide-y divide-cp-border overflow-y-auto p-0" aria-label="Needs your answer">
            {matches.suggested.map((m) => row(m, true))}
          </ul>
        </>
      ) : null}
      {matches.matched.length > 0 ? (
        <details>
          <summary className="cursor-pointer py-2.5 text-sm font-medium text-cp-accent">
            Matched automatically or by you ({matches.matched.length})
          </summary>
          <ul className="m-0 max-h-96 list-none divide-y divide-cp-border overflow-y-auto p-0" aria-label="Matched">
            {matches.matched.map((m) => row(m, false))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
