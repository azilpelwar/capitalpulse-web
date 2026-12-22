import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import type { AccountKind, StatementImport } from './contract';
import { accountTitle, formatRange, kindLabel, plural } from './wording';

interface ImportDoneProps {
  imp: StatementImport;
  kinds: AccountKind[];
  busy: boolean;
  error: string | null;
  onUndo: () => void;
  onBack: () => void;
  onAnother: () => void;
  onClose: () => void;
}

/** Step 3: what the import added, with one undo for all of it. */
export function ImportDone({ imp, kinds, busy, error, onUndo, onBack, onAnother, onClose }: ImportDoneProps) {
  const [confirmUndo, setConfirmUndo] = useState(false);
  const result = imp.result;

  if (imp.status === 'applying') {
    return (
      <p role="status" className="py-6 text-sm text-cp-muted" data-testid="step-done">
        Importing and matching against your other accounts. This can take a minute for a large import.
      </p>
    );
  }

  if (imp.status === 'undone') {
    return (
      <div data-testid="step-done">
        <p role="status" className="text-sm text-cp-text">
          This import was undone. Everything it added has been removed, and matches with your other accounts are back as they
          were.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={onAnother}>
            Import statements
          </Button>
          <Button type="button" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    );
  }

  if (imp.status !== 'applied' || !result) {
    return (
      <div data-testid="step-done">
        <p role="alert" className="text-sm text-cp-loss">
          {error ?? "The import didn't finish. Nothing was saved."}
        </p>
        <div className="mt-4 flex justify-end">
          <Button type="button" size="sm" variant="secondary" onClick={onBack}>
            Back to review
          </Button>
        </div>
      </div>
    );
  }

  const views = new Map(imp.accounts.map((a) => [a.key, a]));
  return (
    <div data-testid="step-done">
      <p role="status" className="text-sm font-medium text-cp-text">
        {plural(result.added, 'new transaction')} imported
        {result.from && result.to ? `, ${formatRange(result.from, result.to)}` : ''}.
        {result.known > 0 ? ` ${plural(result.known, 'was', 'were')} already in CapitalPulse and ${result.known === 1 ? 'is' : 'are'} counted once.` : ''}
      </p>
      <ul className="mt-3 divide-y divide-cp-border border-y border-cp-border">
        {result.accounts.map((o) => {
          const a = views.get(o.key);
          const currency = a?.currency ?? 'CAD';
          return (
            <li key={o.key} className="py-2 text-sm">
              <p className="flex flex-wrap justify-between gap-x-4 text-cp-text">
                <span>
                  {a ? accountTitle(a) : 'Account'}
                  <span className="text-cp-muted"> · {kindLabel(a?.kind ?? null, kinds)}</span>
                </span>
                <span className="tabular-nums text-cp-muted">{plural(o.added, 'new transaction')}</span>
              </p>
              <p className="mt-0.5 text-xs text-cp-muted">
                Spending {formatCurrency(o.spending.amount - o.refunds.amount, currency)}
                {o.income.count > 0 ? ` · Income ${formatCurrency(o.income.amount, currency)}` : ''}
                {o.movedOut.count + o.movedIn.count > 0
                  ? ` · ${plural(o.movedOut.count + o.movedIn.count, 'transfer or payment', 'transfers and payments')} not counted, ${o.paired} matched`
                  : ''}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-cp-muted">
        See the result on the{' '}
        <Link to="/spending" className="text-cp-accent underline underline-offset-2" onClick={onClose}>
          Spending page
        </Link>
        . Imported statements on the Connections page shows what each account covers and lets you undo this import later.
      </p>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        {confirmUndo ? (
          <span className="flex flex-wrap items-center gap-2 text-sm text-cp-text">
            Remove everything this import added?
            <Button type="button" size="sm" variant="danger" loading={busy} onClick={onUndo}>
              Undo import
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmUndo(false)}>
              Keep it
            </Button>
          </span>
        ) : (
          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmUndo(true)}>
            Undo this import
          </Button>
        )}
        <span className="flex gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={onAnother}>
            Import more
          </Button>
          <Button type="button" size="sm" onClick={onClose}>
            Done
          </Button>
        </span>
      </div>
    </div>
  );
}
