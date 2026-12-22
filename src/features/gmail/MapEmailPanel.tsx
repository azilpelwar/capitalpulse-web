import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { gmailService } from '@/services/gmail';
import { friendlyError } from './friendlyError';
import type {
  EmailCandidate,
  GmailEmailPreview,
  GmailFieldMapping,
  MapKind,
  StatementAccountType,
} from './contract';
import { MAP_KINDS } from './contract';

interface MapEmailPanelProps {
  messageId: string;
  /** Called after a mapping is saved, with how many emails were read. */
  onSaved: (result: { parsed: number; remaining: number }) => void;
  onClose: () => void;
}

const KIND_LABEL: Record<MapKind, string> = {
  purchase: 'Purchase (counts as spending)',
  refund: 'Refund (reduces spending)',
  payment: 'Card payment (not spending)',
  transfer: 'Transfer between my accounts (not counted)',
  income: 'Money in (salary, deposit)',
  other: 'Other (shown, not counted)',
};

const ACCOUNT_LABEL: Record<StatementAccountType, string> = {
  credit_card: 'Credit card',
  checking: 'Chequing',
  savings: 'Savings',
};

function optionLabel(c: EmailCandidate): string {
  const value = c.kind === 'amount' && c.currency ? `${c.currency} ${c.value}` : String(c.value);
  return c.context ? `${value}  (after "${c.context}")` : value;
}

/**
 * Map a review email's fields once. CapitalPulse saves where each field sits
 * for this sender and subject pattern, so later emails like it are read with no
 * code change. The email text is fetched for this view only.
 */
export function MapEmailPanel({ messageId, onSaved, onClose }: MapEmailPanelProps) {
  const [preview, setPreview] = useState<GmailEmailPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [mapping, setMapping] = useState<GmailFieldMapping | null>(null);

  useEffect(() => {
    let alive = true;
    gmailService
      .getGmailReviewPreview(messageId)
      .then((p) => {
        if (!alive) return;
        setPreview(p);
        const c = p.candidates;
        const direction = c.direction === 'credit' ? 'credit' : 'debit';
        setMapping({
          amount: c.amounts[0]?.id ?? '',
          date: c.dates[0]?.id ?? null,
          card: c.cards.length === 1 ? c.cards[0]!.id : null,
          merchant: c.merchants.length === 1 ? c.merchants[0]!.id : null,
          direction,
          accountType: /credit card/i.test(p.text) ? 'credit_card' : 'checking',
          kind: direction === 'debit' ? 'purchase' : 'income',
        });
      })
      .catch((e: unknown) => {
        if (alive) setError(friendlyError(e, "Couldn't load this email."));
      });
    return () => {
      alive = false;
    };
  }, [messageId]);

  const kinds = useMemo(() => (mapping ? MAP_KINDS[mapping.direction] : []), [mapping]);

  const save = async () => {
    if (!mapping || !mapping.amount) return;
    setSaving(true);
    setError(null);
    try {
      onSaved(await gmailService.mapGmailReview(messageId, mapping));
    } catch (e: unknown) {
      setError(friendlyError(e, "Couldn't save the mapping."));
    } finally {
      setSaving(false);
    }
  };

  const select = (
    label: string,
    field: 'amount' | 'date' | 'card' | 'merchant',
    options: EmailCandidate[],
    optional: boolean,
  ) => (
    <label className="block text-xs text-cp-muted">
      {label}
      <select
        className="mt-1 block w-full rounded-cp border border-cp-border bg-cp-card px-2 py-1.5 text-sm text-cp-text"
        value={mapping?.[field] ?? ''}
        onChange={(e) => setMapping((m) => (m ? { ...m, [field]: e.target.value || null } : m))}
      >
        {optional ? <option value="">Not in this email</option> : null}
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {optionLabel(c)}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="mt-2 rounded-cp border border-cp-border bg-cp-card p-3" data-testid="map-email">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-medium text-cp-text">Read this email</p>
        <button type="button" className="text-xs text-cp-muted hover:text-cp-text" onClick={onClose}>
          Cancel
        </button>
      </div>
      {error ? (
        <p role="alert" className="mb-2 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
      {!preview && !error ? <p className="text-sm text-cp-muted">Loading the email from Gmail…</p> : null}
      {preview && mapping ? (
        preview.candidates.amounts.length === 0 ? (
          <p className="text-sm text-cp-muted">No amount in this email, so it isn't a transaction. You can ignore it.</p>
        ) : (
          <>
            <pre
              className="mb-3 max-h-48 overflow-auto whitespace-pre-wrap rounded-cp border border-cp-border bg-cp-canvas p-2 text-xs text-cp-text"
              aria-label="Email text"
            >
              {preview.text}
            </pre>
            <div className="grid gap-2 sm:grid-cols-2">
              {select('Amount', 'amount', preview.candidates.amounts, false)}
              {select('Date', 'date', preview.candidates.dates, true)}
              {select('Card or account number', 'card', preview.candidates.cards, true)}
              {select('Merchant', 'merchant', preview.candidates.merchants, true)}
              <label className="block text-xs text-cp-muted">
                Money
                <select
                  className="mt-1 block w-full rounded-cp border border-cp-border bg-cp-card px-2 py-1.5 text-sm text-cp-text"
                  value={mapping.direction}
                  onChange={(e) => {
                    const direction = e.target.value === 'credit' ? 'credit' : 'debit';
                    setMapping((m) =>
                      m ? { ...m, direction, kind: MAP_KINDS[direction].includes(m.kind) ? m.kind : MAP_KINDS[direction][0]! } : m,
                    );
                  }}
                >
                  <option value="debit">Out (spent, paid, withdrawn)</option>
                  <option value="credit">In (received, refunded, deposited)</option>
                </select>
              </label>
              <label className="block text-xs text-cp-muted">
                Account
                <select
                  className="mt-1 block w-full rounded-cp border border-cp-border bg-cp-card px-2 py-1.5 text-sm text-cp-text"
                  value={mapping.accountType}
                  onChange={(e) =>
                    setMapping((m) => (m ? { ...m, accountType: e.target.value as StatementAccountType } : m))
                  }
                >
                  {(Object.keys(ACCOUNT_LABEL) as StatementAccountType[]).map((k) => (
                    <option key={k} value={k}>
                      {ACCOUNT_LABEL[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs text-cp-muted sm:col-span-2">
                What is it
                <select
                  className="mt-1 block w-full rounded-cp border border-cp-border bg-cp-card px-2 py-1.5 text-sm text-cp-text"
                  value={mapping.kind}
                  onChange={(e) => setMapping((m) => (m ? { ...m, kind: e.target.value as MapKind } : m))}
                >
                  {kinds.map((k) => (
                    <option key={k} value={k}>
                      {KIND_LABEL[k]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-cp-muted">
              Saved for this sender and subject, so later emails like this one are read automatically. Only where
              each field sits is saved, not the email.
            </p>
            <Button type="button" size="sm" className="mt-2" loading={saving} disabled={!mapping.amount} onClick={() => void save()}>
              Save and read these emails
            </Button>
          </>
        )
      ) : null}
    </div>
  );
}
