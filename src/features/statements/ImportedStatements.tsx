import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { AppIcon } from '@/design/Icons';
import type { SpendingAccount } from '@/features/gmail/contract';
import { friendlyError } from '@/features/gmail/friendlyError';
import { gmailService } from '@/services/gmail';
import { statementImportService } from '@/services/statementImports';
import type { AccountCoverage, AccountKind, ImportSummary } from './contract';
import { IMPORTED_TREATMENTS, formatDay, formatRange, gapsText, plural } from './wording';

interface ImportedStatementsProps {
  refreshTrigger?: number;
  /** Open the import dialog: a new import, or one started earlier. */
  onImport: (resumeId?: string) => void;
  onChanged: (message: string) => void;
}

const field =
  'rounded-cp border border-cp-border bg-cp-canvas py-1.5 pl-2 pr-7 text-xs text-cp-text focus:border-cp-accent focus:outline-none';

function accountName(a: SpendingAccount | undefined): string {
  if (!a) return 'Account';
  return `${a.name ?? a.institution}${a.last4 ? ` ••${a.last4}` : ''}`;
}

function filesText(files: string[]): string {
  if (files.length === 0) return 'No files';
  const shown = files.slice(0, 2).join(', ');
  return files.length > 2 ? `${shown} and ${files.length - 2} more` : shown;
}

/**
 * What has been imported from statements: for each account the dates its
 * statements cover and any gap between them, and every import with an undo.
 */
export function ImportedStatements({ refreshTrigger = 0, onImport, onChanged }: ImportedStatementsProps) {
  const [data, setData] = useState<{ imports: ImportSummary[]; coverage: AccountCoverage[] } | null>(null);
  const [accounts, setAccounts] = useState<SpendingAccount[]>([]);
  const [kinds, setKinds] = useState<AccountKind[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmUndo, setConfirmUndo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const [list, accts, k] = await Promise.all([
        statementImportService.listImports(signal),
        gmailService.listSpendingAccounts().catch(() => [] as SpendingAccount[]),
        statementImportService.listAccountKinds().catch(() => [] as AccountKind[]),
      ]);
      if (signal?.aborted) return;
      setData(list);
      setAccounts(accts);
      setKinds(k);
    } catch {
      // Nothing imported yet, or an older backend: the section stays hidden.
      if (!signal?.aborted) setData(null);
    }
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    void (async () => {
      await Promise.resolve();
      await load(ctrl.signal);
    })();
    return () => ctrl.abort();
  }, [load, refreshTrigger]);

  const run = async (key: string, work: () => Promise<void>, done: string, failed: string) => {
    setBusy(key);
    setError(null);
    try {
      await work();
      await load();
      onChanged(done);
    } catch (e: unknown) {
      setError(friendlyError(e, failed));
    } finally {
      setBusy(null);
      setConfirmUndo(null);
    }
  };

  if (!data || (data.imports.length === 0 && data.coverage.length === 0)) return null;
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const changeable = kinds.filter((k) => IMPORTED_TREATMENTS.includes(k.treatment));
  const history = data.imports.filter((i) => i.status !== 'undone');

  return (
    <section className="mt-4 rounded-cp-md border border-cp-border bg-cp-card p-4" aria-labelledby="imported-statements-title" data-testid="imported-statements">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="imported-statements-title" className="text-sm font-medium text-cp-text">
          Imported statements
        </h3>
        <Button type="button" size="sm" variant="ghost" icon={<AppIcon name="plus" size={14} />} onClick={() => onImport()}>
          Add statements
        </Button>
      </div>

      {data.coverage.length > 0 ? (
        <ul className="mt-2 divide-y divide-cp-border border-y border-cp-border" aria-label="Accounts with imported statements">
          {data.coverage.map((c) => {
            const a = byId.get(c.accountId);
            return (
              <li key={c.accountId} className="py-2.5 text-sm" data-testid={`coverage-${c.accountId}`}>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                  <div className="min-w-0">
                    <p className="text-cp-text">{accountName(a)}</p>
                    <p className="text-xs tabular-nums text-cp-muted">
                      {formatRange(c.from, c.to)} · {plural(c.files, 'file')}
                    </p>
                  </div>
                  {a && changeable.length > 0 ? (
                    <label className="flex items-center gap-2 text-xs text-cp-muted">
                      Counted as
                      <select
                        className={field}
                        value={a.accountType}
                        disabled={busy !== null}
                        aria-label={`Kind of account for ${accountName(a)}`}
                        onChange={(e) =>
                          void run(
                            `kind-${a.id}`,
                            () => statementImportService.changeAccountKind(a.id, e.target.value),
                            `${accountName(a)} is now counted as ${changeable.find((k) => k.kind === e.target.value)?.label.toLowerCase() ?? 'that kind'}.`,
                            "Couldn't change the kind of account. Try again.",
                          )
                        }
                      >
                        {changeable.some((k) => k.kind === a.accountType) ? null : <option value={a.accountType}>{a.accountType.replace(/_/g, ' ')}</option>}
                        {changeable.map((k) => (
                          <option key={k.kind} value={k.kind}>
                            {k.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                </div>
                {c.gaps.length > 0 ? (
                  <p className="mt-1 text-xs text-cp-text">
                    <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-cp-loss align-middle" aria-hidden />
                    No statement covers {gapsText(c.gaps)}.
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-cp-muted">No gaps between these dates.</p>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      {history.length > 0 ? (
        <details className="mt-3" open={data.coverage.length === 0}>
          <summary className="cursor-pointer text-xs text-cp-muted">Import history ({history.length})</summary>
          <ul className="mt-2 space-y-2" aria-label="Import history">
            {history.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs" data-testid={`import-${i.id}`}>
                <span className="min-w-0">
                  <span className="text-cp-text">{formatDay(i.appliedAt ?? i.createdAt)}</span>
                  <span className="text-cp-muted">
                    {' · '}
                    {filesText(i.files)}
                    {i.status === 'applied'
                      ? ` · ${plural(i.added, 'transaction')} added${i.known > 0 ? `, ${i.known} already here` : ''}`
                      : ` · Not imported yet${i.questions > 0 ? `, ${plural(i.questions, 'question')} open` : ''}`}
                  </span>
                </span>
                {i.status === 'applied' ? (
                  confirmUndo === i.id ? (
                    <span className="flex items-center gap-2 text-cp-text">
                      Remove everything it added?
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        loading={busy === `undo-${i.id}`}
                        onClick={() =>
                          void run(
                            `undo-${i.id}`,
                            () => statementImportService.undoImport(i.id),
                            'Import undone. Everything it added has been removed.',
                            "Couldn't undo the import. Try again.",
                          )
                        }
                      >
                        Undo import
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmUndo(null)}>
                        Keep it
                      </Button>
                    </span>
                  ) : (
                    <button type="button" className="text-cp-muted underline underline-offset-2 hover:text-cp-text" onClick={() => setConfirmUndo(i.id)}>
                      Undo
                    </button>
                  )
                ) : i.status === 'applying' || i.status === 'previewing' ? (
                  <span className="text-cp-muted">Working…</span>
                ) : (
                  <button type="button" className="text-cp-accent underline underline-offset-2" onClick={() => onImport(i.id)}>
                    Continue
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-cp-muted">To replace a file, undo its import and import the right file.</p>
        </details>
      ) : null}

      {error ? (
        <p role="alert" className="mt-2 text-xs text-cp-loss">
          {error}
        </p>
      ) : null}
    </section>
  );
}
