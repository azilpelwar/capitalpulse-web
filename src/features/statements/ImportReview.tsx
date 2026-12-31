import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';
import type { AccountAnswer, AccountKind, AccountOutcome, ImportAccount, StatementImport } from './contract';
import { HOW_IT_COUNTS, accountTitle, formatRange, gapsText, kindLabel, plural } from './wording';

const field =
  'rounded-cp border border-cp-border bg-cp-canvas py-2 pl-2.5 pr-8 text-sm text-cp-text focus:border-cp-accent focus:outline-none';

interface ImportReviewProps {
  imp: StatementImport;
  kinds: AccountKind[];
  busy: boolean;
  error: string | null;
  onAnswer: (account: ImportAccount, change: AccountAnswer) => void;
  onBack: () => void;
  onRetry: () => void;
  onImport: () => void;
}

/** Step 2: everything found, how it will count, and the open questions, before anything is saved. */
export function ImportReview({ imp, kinds, busy, error, onAnswer, onBack, onRetry, onImport }: ImportReviewProps) {
  const checking = busy || imp.status === 'previewing';
  const preview = imp.status === 'ready' ? imp.preview : null;
  const outcomes = new Map((preview?.accounts ?? []).map((o) => [o.key, o]));
  const held = imp.accounts.filter((a) => a.outcome === 'held').length;
  const importable = imp.accounts.filter((a) => a.outcome === 'import').length;

  return (
    <div data-testid="step-review">
      <p className="text-sm text-cp-muted">
        Nothing is saved yet. Check what was found and how each account will be counted. You can change the bank, currency
        and kind of an account here.
      </p>

      <ul className="mt-3 space-y-3">
        {imp.accounts.map((a) => (
          <AccountCard key={a.key} account={a} kinds={kinds} outcome={outcomes.get(a.key) ?? null} disabled={checking} onAnswer={onAnswer} />
        ))}
      </ul>

      <div className="mt-4 rounded-cp border border-cp-border bg-cp-canvas px-3 py-2.5 text-sm" role="status" data-testid="review-summary">
        {checking ? (
          <span className="text-cp-muted">Checking against what CapitalPulse already has…</span>
        ) : preview ? (
          <span className="text-cp-text">
            {plural(preview.added, 'new transaction')} will be added.
            {preview.known > 0 ? ` ${plural(preview.known, 'is', 'are')} already in CapitalPulse and will be counted once.` : ''}
            {held > 0 ? ` ${plural(held, 'account')} with an open question will be left out.` : ''}
          </span>
        ) : (
          <span className="text-cp-text">
            {importable === 0 ? 'There is nothing to import yet. Answer the questions above, or go back and add files.' : 'The check did not finish.'}{' '}
            {importable > 0 ? (
              <button type="button" className="text-cp-accent underline underline-offset-2" onClick={onRetry}>
                Check again
              </button>
            ) : null}
          </span>
        )}
      </div>

      {error ? (
        <p role="alert" className="mt-2 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex justify-between gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onBack}>
          Back
        </Button>
        <Button type="button" size="sm" disabled={checking || !preview || preview.accounts.length === 0} loading={busy} onClick={onImport}>
          {preview ? `Import ${plural(preview.added, 'transaction')}` : 'Import'}
        </Button>
      </div>
    </div>
  );
}

function AccountCard({
  account: a,
  kinds,
  outcome,
  disabled,
  onAnswer,
}: {
  account: ImportAccount;
  kinds: AccountKind[];
  outcome: AccountOutcome | null;
  disabled: boolean;
  onAnswer: (account: ImportAccount, change: AccountAnswer) => void;
}) {
  const [editing, setEditing] = useState(false);
  const money = (n: number) => (a.currency ? formatCurrency(n, a.currency) : n.toFixed(2));
  const asks = a.outcome === 'held';

  return (
    <li className="rounded-cp border border-cp-border p-3" data-testid={`review-account-${a.key}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-cp-text">{accountTitle(a)}</p>
          <p className="mt-0.5 text-xs text-cp-muted">
            {plural(a.files, 'file')} · {plural(a.rows, 'transaction')} · {formatRange(a.from, a.to)}
            {outcome ? ` · ${outcome.created ? 'New account' : 'Already in CapitalPulse'}` : ''}
          </p>
        </div>
        {!asks ? (
          <label className="flex items-center gap-2 text-xs text-cp-muted">
            Kind
            <select
              className={field}
              value={a.kind ?? ''}
              disabled={disabled}
              aria-label={`Kind of account for ${accountTitle(a)}`}
              onChange={(e) => onAnswer(a, { kind: e.target.value })}
            >
              {kinds.map((k) => (
                <option key={k.kind} value={k.kind}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {a.skipped ? (
        <p className="mt-2 text-sm text-cp-muted">Left out of this import.</p>
      ) : asks ? (
        <QuestionForm account={a} kinds={kinds} disabled={disabled} onAnswer={onAnswer} />
      ) : a.treatment ? (
        <>
          <p className="mt-2 text-sm text-cp-text">
            <span className="text-cp-muted">How it counts: </span>
            {HOW_IT_COUNTS[a.treatment]}
          </p>
          {a.kindSource === 'remembered' ? (
            <p className="mt-1 text-xs text-cp-muted">Counted as {kindLabel(a.kind, kinds).toLowerCase()} because that is how this account is already set up.</p>
          ) : null}
          {outcome ? (
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
              <Stat label="New" value={plural(outcome.added, 'transaction')} />
              <Stat label="Already here" value={String(outcome.known)} />
              <Stat label="Spending" value={money(outcome.spending.amount - outcome.refunds.amount)} />
              {a.treatment === 'bank' ? (
                <Stat label="Income" value={money(outcome.income.amount)} />
              ) : (
                <Stat label="Payments in" value={money(outcome.movedIn.amount)} />
              )}
              <Stat
                label="Transfers, not counted"
                value={`${outcome.movedOut.count + outcome.movedIn.count} (${outcome.paired} matched to your other accounts)`}
                wide
              />
            </dl>
          ) : null}
        </>
      ) : null}

      {editing && !asks && !a.skipped ? (
        <DetailsForm
          account={a}
          disabled={disabled}
          onCancel={() => setEditing(false)}
          onSave={(change) => {
            setEditing(false);
            if (Object.keys(change).length > 0) onAnswer(a, change);
          }}
        />
      ) : null}

      {a.gaps.length > 0 && !a.skipped ? (
        <p className="mt-2 text-xs text-cp-text">No statement covers {gapsText(a.gaps)}. You can add the missing files now or later.</p>
      ) : null}
      {a.balance.mismatch > 0 && !a.skipped ? (
        <p className="mt-1 text-xs text-cp-loss">
          {plural(a.balance.mismatch, 'file')} did not add up to the closing balance printed on the statement. A transaction may be
          missing or misread.
        </p>
      ) : null}
      {(a.unbalanced?.length ?? 0) > 0 && !a.skipped ? (
        <ul className="mt-1 space-y-0.5 text-xs text-cp-text">
          {a.unbalanced!.map((u) => (
            <li key={`${u.fileName}|${u.from}`}>
              <span className="break-all">{u.fileName}</span> ({formatRange(u.from, u.to)}):{' '}
              {u.difference == null ? 'does not add up' : `off by ${money(Math.abs(u.difference))}`}
            </li>
          ))}
        </ul>
      ) : null}

      {!asks && !a.skipped && !editing ? (
        <button
          type="button"
          disabled={disabled}
          className="mr-4 mt-2 text-xs text-cp-muted underline underline-offset-2 hover:text-cp-text disabled:opacity-60"
          onClick={() => setEditing(true)}
        >
          Change bank or currency
        </button>
      ) : null}
      {a.outcome === 'import' || a.outcome === 'held' || a.outcome === 'skipped' ? (
        <button
          type="button"
          disabled={disabled}
          className="mt-2 text-xs text-cp-muted underline underline-offset-2 hover:text-cp-text disabled:opacity-60"
          onClick={() => onAnswer(a, { skipped: !a.skipped })}
        >
          {a.skipped ? 'Include this account' : 'Leave this account out'}
        </button>
      ) : null}
    </li>
  );
}

/** Correct the bank or the currency of an account the files did settle. */
function DetailsForm({
  account: a,
  disabled,
  onSave,
  onCancel,
}: {
  account: ImportAccount;
  disabled: boolean;
  onSave: (change: AccountAnswer) => void;
  onCancel: () => void;
}) {
  const [bankName, setBankName] = useState(a.bankName ?? '');
  const [currency, setCurrency] = useState(a.currency ?? '');
  const bank = bankName.trim();
  const code = currency.trim().toUpperCase();
  const ready = bank !== '' && /^[A-Z]{3}$/.test(code);

  return (
    <form
      className="mt-2 flex flex-wrap items-end gap-3 rounded-cp border border-cp-border bg-cp-canvas p-3"
      data-testid="account-details"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        const change: AccountAnswer = { ...(bank !== a.bankName ? { bankName: bank } : {}), ...(code !== a.currency ? { currency: code } : {}) };
        // It was matched to an account by the old details, so that match no longer holds.
        if (a.targetAccountId && Object.keys(change).length > 0) change.targetAccountId = null;
        onSave(change);
      }}
    >
      <label className="flex flex-col gap-1 text-xs text-cp-muted">
        Bank or card
        <input className={field} value={bankName} maxLength={100} disabled={disabled} onChange={(e) => setBankName(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-cp-muted">
        Currency (3 letters)
        <input className={`${field} w-24 uppercase`} value={currency} maxLength={3} disabled={disabled} onChange={(e) => setCurrency(e.target.value)} />
      </label>
      <Button type="submit" size="sm" disabled={disabled || !ready}>
        Save
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </form>
  );
}

function Stat({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2 sm:col-span-4' : undefined}>
      <dt className="text-cp-muted">{label}</dt>
      <dd className="tabular-nums text-cp-text">{value}</dd>
    </div>
  );
}

/** Only what the files didn't settle is asked. */
function QuestionForm({
  account: a,
  kinds,
  disabled,
  onAnswer,
}: {
  account: ImportAccount;
  kinds: AccountKind[];
  disabled: boolean;
  onAnswer: (account: ImportAccount, change: AccountAnswer) => void;
}) {
  const [kind, setKind] = useState(a.kind ?? a.kindSuggestion ?? '');
  const [bankName, setBankName] = useState(a.bankName ?? '');
  const [currency, setCurrency] = useState(a.currency ?? '');
  const asks = (what: ImportAccount['needs'][number]) => a.needs.includes(what);
  const ready =
    (!asks('kind') || kind !== '') && (!asks('bank') || bankName.trim() !== '') && (!asks('currency') || /^[A-Za-z]{3}$/.test(currency.trim()));
  const picked = kinds.find((k) => k.kind === kind);

  return (
    <form
      className="mt-2 rounded-cp border border-cp-accent-border bg-cp-accent-soft p-3"
      data-testid="account-question"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        onAnswer(a, {
          ...(asks('kind') ? { kind } : {}),
          ...(asks('bank') ? { bankName: bankName.trim() } : {}),
          ...(asks('currency') ? { currency: currency.trim().toUpperCase() } : {}),
        });
      }}
    >
      <p className="text-sm text-cp-text">The files don't say everything about this account. It is left out until you answer.</p>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        {asks('kind') ? (
          <label className="flex flex-col gap-1 text-xs text-cp-muted">
            What kind of account is it?
            <select className={field} value={kind} disabled={disabled} onChange={(e) => setKind(e.target.value)}>
              <option value="">Choose…</option>
              {kinds.map((k) => (
                <option key={k.kind} value={k.kind}>
                  {k.label}
                  {k.kind === a.kindSuggestion ? ' (looks like this)' : ''}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {asks('bank') ? (
          <label className="flex flex-col gap-1 text-xs text-cp-muted">
            Which bank or card is it from?
            <input className={field} value={bankName} maxLength={100} disabled={disabled} onChange={(e) => setBankName(e.target.value)} />
          </label>
        ) : null}
        {asks('currency') ? (
          <label className="flex flex-col gap-1 text-xs text-cp-muted">
            Currency (3 letters)
            <input
              className={`${field} w-24 uppercase`}
              value={currency}
              maxLength={3}
              disabled={disabled}
              onChange={(e) => setCurrency(e.target.value)}
            />
          </label>
        ) : null}
        <Button type="submit" size="sm" disabled={disabled || !ready}>
          Save answer
        </Button>
      </div>
      {picked ? <p className="mt-2 text-xs text-cp-text">{HOW_IT_COUNTS[picked.treatment]}</p> : null}
      <p className="mt-1 text-xs text-cp-muted">CapitalPulse remembers this for the account, so later files are not asked about.</p>
    </form>
  );
}
