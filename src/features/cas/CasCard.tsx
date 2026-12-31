import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { AppIcon } from '@/design/Icons';
import { ConnectionRow } from '@/features/connections/ConnectionTable';
import { friendlyError } from '@/features/gmail/friendlyError';
import { casService } from '@/services/cas';
import { CAMS_CAS_URL, MAX_CAS_PDF_BYTES, isValidCamsPassword, type CasAccount, type CasImport, type CasStatus } from './contract';
import { CasSetupForm } from './CasSetupForm';
import { copyText } from '@/utils/copyText';

interface CasCardProps {
  refreshTrigger?: number;
  onChanged?: (message: string) => void;
}

const field =
  'rounded-cp border border-cp-border bg-cp-card px-3 py-2 text-sm text-cp-text focus:border-cp-accent focus:outline-none';

const STATUS_TEXT: Record<string, string> = {
  queued: 'Waiting',
  running: 'Reading',
  imported: 'Imported',
  history: 'Older statement, kept as history',
  wrong_password: "Couldn't open: password needed",
  not_cas: 'Not a CAS statement',
  failed: "Couldn't read",
};

/** Statements that did not import can be cleared from the list. */
const DISMISSABLE = new Set(['wrong_password', 'failed', 'not_cas']);

const ISSUER: Record<string, string> = { CDSL: 'CDSL', NSDL: 'NSDL', CAMS: 'CAMS', KFINTECH: 'KFintech' };

async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

function fmtDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function accountName(a: CasAccount): string {
  if (a.kind === 'mf_folios') return 'Mutual fund folios';
  return `${a.brokerName ?? 'Demat account'}${a.accountLast4 ? ` ••${a.accountLast4}` : ''}${a.depository ? ` (${a.depository})` : ''}`;
}

function importLabel(i: CasImport): string {
  if (i.issuer) return `${ISSUER[i.issuer] ?? i.issuer}${i.periodTo ? ` to ${fmtDate(i.periodTo)}` : ''}`;
  // A statement that never opened has no issuer or period: say who sent it and when, so rows can be told apart.
  if (i.source === 'upload') return `Upload${i.fileName ? ` · ${i.fileName}` : ''}${i.createdAt ? ` · ${fmtDate(i.createdAt)}` : ''}`;
  return `Email${i.senderDomain ? ` from ${i.senderDomain}` : ''}${i.receivedAt ? ` · received ${fmtDate(i.receivedAt)}` : ''}`;
}

/** Connections → Investments: India holdings from CAS statements. */
export function CasCard({ refreshTrigger = 0, onChanged }: CasCardProps) {
  const [status, setStatus] = useState<CasStatus | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [camsPassword, setCamsPassword] = useState<string | null>(null);
  const [ownPassword, setOwnPassword] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [file, setFile] = useState<File | null>(null);
  const [filePassword, setFilePassword] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setStatus(await casService.getCasStatus());
    } catch {
      setStatus(null); // feature off or not reachable: show nothing
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      await load();
    })();
  }, [load, refreshTrigger]);

  // While a statement is being read, refresh every few seconds.
  useEffect(() => {
    if (!status?.running) return undefined;
    const t = setTimeout(() => void load(), 4000);
    return () => clearTimeout(t);
  }, [status, load]);

  if (!status) return null;

  const run = async (key: string, fn: () => Promise<void>, fallback: string) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e: unknown) {
      setError(friendlyError(e, fallback));
    } finally {
      setBusy(null);
      await load();
    }
  };

  const id = status.identity;
  const covered = status.accounts.filter((a) => a.coveredBy === 'cas');
  // Waiting for an answer, or counted from statements while Kite holds most of the same shares.
  const pending = status.accounts.filter((a) => a.coveredBy === 'pending' || a.kiteQuestion);
  const current = status.imports.filter((i) => !i.superseded);
  const superseded = status.imports.filter((i) => i.superseded);
  const supersededCount = Math.max(status.supersededStatements ?? 0, superseded.length);
  const holdings = covered.reduce((n, a) => n + a.holdings, 0);
  const attention = status.attention.length > 0 || status.gmail.needsReconnect;
  const mismatched = status.accounts.filter((a) => status.mismatchedAccounts?.includes(a.id));
  const unconfirmed = status.unconfirmedFunds ?? [];
  const noEmailPath = !status.gmail.connected || status.attention.includes('no_statements_found') || status.attention.includes('statements_stale');

  const dismiss = (importId: string) =>
    run(`dismiss-${importId}`, () => casService.dismissCasImport(importId), "Couldn't dismiss the statement. Try again.");

  const upload = () =>
    run(
      'upload',
      async () => {
        if (!file) return;
        if (file.size > MAX_CAS_PDF_BYTES) throw new Error('too large');
        const r = await casService.uploadCasStatement({
          fileName: file.name,
          dataBase64: await fileToBase64(file),
          ...(filePassword.trim() ? { password: filePassword.trim() } : {}),
        });
        setFile(null);
        setFilePassword('');
        if (fileInput.current) fileInput.current.value = '';
        onChanged?.(r.duplicate ? 'This statement was already imported.' : 'Statement uploaded. It takes up to a minute to read.');
      },
      file && file.size > MAX_CAS_PDF_BYTES ? 'This PDF is larger than 4 MB.' : "Couldn't upload the statement. Try again.",
    );

  return (
    <ConnectionRow
      testId="cas-card"
      name="India investments"
      via="CAS statements (CDSL, NSDL, CAMS)"
      icon="globe"
      accounts={id ? `${holdings} holding${holdings === 1 ? '' : 's'}` : undefined}
      accountCount={id ? covered.length : undefined}
      countInSummary={Boolean(id)}
      lastSynced={status.lastStatementDate ? `Statement ${fmtDate(status.lastStatementDate)}` : undefined}
      status={!id ? 'not-connected' : attention ? 'attention' : 'connected'}
      statusLabel={!id ? 'Set up' : pending.length ? 'Confirm accounts' : undefined}
      defaultOpen={!!id && attention}
    >
      {!id || editing ? (
        <CasSetupForm
          current={id}
          onCancel={id ? () => setEditing(false) : undefined}
          onSaved={(r) => {
            setEditing(false);
            onChanged?.(
              r.panChanged
                ? 'PAN changed. Earlier India statements were removed; statements for the new PAN will be read.'
                : status.gmail.connected
                  ? 'Saved. CapitalPulse will read your CAS emails within a few minutes.'
                  : 'Saved. Connect Gmail or upload a CAS statement to import holdings.',
            );
            if (status.gmail.connected) void casService.syncCasEmail().catch(() => undefined);
            void load();
          }}
        />
      ) : (
        <div className="space-y-4 text-sm" data-testid="cas-details">
          {pending.length > 0 ? (
            <div className="rounded-cp border border-cp-border bg-cp-canvas p-3" data-testid="cas-pending">
              <p className="font-medium text-cp-text">Is this account already connected through Kite?</p>
              <p className="mt-1 text-xs text-cp-muted">
                Its shares match your Kite holdings. Pick Kite to avoid counting them twice, or import it from the statement.
                {pending.some((a) => a.kiteQuestion) ? ' Until you answer, these shares may be counted twice.' : ''}
              </p>
              {pending.map((a) => (
                <div key={a.id} className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-cp-text">{accountName(a)}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={busy === `kite-${a.id}`}
                    onClick={() => void run(`kite-${a.id}`, () => casService.setCasAccountCoverage(a.id, 'kite'), "Couldn't update the account.")}
                  >
                    Yes, Kite covers it
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    loading={busy === `cas-${a.id}`}
                    onClick={() => void run(`cas-${a.id}`, () => casService.setCasAccountCoverage(a.id, 'cas'), "Couldn't update the account.")}
                  >
                    No, import from statement
                  </Button>
                </div>
              ))}
            </div>
          ) : null}

          {status.accounts.length > 0 ? (
            <ul className="space-y-1" aria-label="India accounts">
              {status.accounts
                .filter((a) => a.coveredBy !== 'pending')
                .map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-cp-text">{accountName(a)}</span>
                    <span className="text-xs text-cp-muted">
                      {a.coveredBy === 'kite'
                        ? 'From Kite'
                        : `${a.holdings} holding${a.holdings === 1 ? '' : 's'}${a.lastStatementDate ? ` · ${fmtDate(a.lastStatementDate)}` : ''}`}
                      {/* Leaving an account to Kite takes its shares out of the totals: offered only when Kite holds some of them. */}
                      {a.kind === 'demat' && (a.coveredBy === 'kite' || (a.kiteOverlap ?? 0) > 0) ? (
                        <button
                          type="button"
                          className="ml-2 text-cp-accent underline underline-offset-2"
                          onClick={() =>
                            void run(
                              `swap-${a.id}`,
                              () => casService.setCasAccountCoverage(a.id, a.coveredBy === 'kite' ? 'cas' : 'kite'),
                              "Couldn't update the account.",
                            )
                          }
                        >
                          {a.coveredBy === 'kite' ? 'Import from statement' : 'Kite covers this'}
                        </button>
                      ) : null}
                    </span>
                  </li>
                ))}
            </ul>
          ) : status.running ? (
            <p className="text-cp-muted" role="status">
              Reading statements…
            </p>
          ) : (
            <p className="text-cp-muted">No statements imported yet.</p>
          )}

          {status.attention.includes('wrong_password') ? (
            <p className="text-cp-loss" role="status">
              A statement didn't open with your PAN or the CAMS password. Upload it below with its password.
            </p>
          ) : null}
          {mismatched.length > 0 ? (
            <p className="text-cp-loss" role="status" data-testid="cas-mismatch">
              The newest statement for {mismatched.map(accountName).join(', ')} doesn't add up to the total printed on it,
              so a holding may be missing or wrong. Nothing is removed on its word; the next statement that adds up replaces it.
            </p>
          ) : null}
          {unconfirmed.length > 0 ? (
            <div className="rounded-cp border border-cp-border bg-cp-canvas p-3" role="status" data-testid="cas-unconfirmed">
              <p className="font-medium text-cp-text">
                {unconfirmed.length === 1 ? '1 fund is' : `${unconfirmed.length} funds are`} not in your newest statement
              </p>
              <p className="mt-1 text-xs text-cp-muted">
                Nothing on record shows a sale, so {unconfirmed.length === 1 ? 'it is' : 'they are'} still counted in your
                totals. A CAMS statement with zero balance folios (below) settles this.
              </p>
              <ul className="mt-2 space-y-1 text-xs text-cp-text">
                {unconfirmed.map((f, i) => (
                  <li key={`${f.name}-${i}`}>
                    {f.name ?? 'Unnamed fund'}
                    {f.lastSeen ? <span className="text-cp-muted"> · last listed {fmtDate(f.lastSeen)}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {status.gmail.needsReconnect ? (
            <p className="text-cp-loss" role="status">
              Gmail needs to be reconnected (Spending → Gmail) before new statements can be read.
            </p>
          ) : null}

          {noEmailPath ? (
            <div className="rounded-cp border border-cp-border bg-cp-canvas p-3" data-testid="cas-no-email">
              <p className="font-medium text-cp-text">
                {!status.gmail.connected
                  ? 'No Gmail connected'
                  : status.attention.includes('statements_stale')
                    ? 'No recent statement'
                    : 'No CAS emails found in your inbox'}
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-cp-muted">
                <li>
                  CDSL and NSDL email a CAS each month you have transactions, otherwise every six months, to the email on
                  your demat account. If it never arrives, update that email with your broker.
                </li>
                <li>
                  Mutual funds held directly with fund houses (no demat): ask CAMS for a CAS. CapitalPulse gives you a
                  password to use; you fill and submit the CAMS form yourself.
                </li>
                <li>Or upload any CAS PDF below.</li>
              </ul>
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="font-medium text-cp-text">Ask CAMS for a statement</p>
            <p className="text-xs text-cp-muted">
              On the CAMS page pick <strong>Detailed</strong>, <strong>Specific period</strong> from your first investment to
              today, <strong>With zero balance folios</strong>, and enter the email CapitalPulse reads. For the password,
              create one below or use your own and save it here, so CapitalPulse can open the PDF when it arrives. CAMS
              emails it within minutes.
            </p>
            {camsPassword ? (
              <div className="rounded-cp border border-cp-border bg-cp-canvas p-3" data-testid="cams-password">
                <p className="text-xs text-cp-muted">Password for the CAMS form</p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <code
                    className="select-all font-mono text-2xl font-semibold tracking-[0.2em] text-cp-text"
                    aria-label={`CAMS password ${camsPassword.split('').join(' ')}`}
                  >
                    {camsPassword}
                  </code>
                  <button
                    type="button"
                    className="text-sm text-cp-accent underline underline-offset-2"
                    onClick={() => void copyText(camsPassword).then((ok) => setCopyState(ok ? 'copied' : 'failed'))}
                  >
                    {copyState === 'copied' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                {copyState === 'failed' ? (
                  <p className="mt-1 text-xs text-cp-loss" role="status">
                    Couldn't copy. Select the password and copy it.
                  </p>
                ) : null}
                <p className="mt-1 text-xs text-cp-muted">
                  CAMS doesn't allow pasting, so type it exactly (capitals matter) in both password boxes. It has no look-alike
                  characters (no I, l, 1, O or 0). Shown once; a new one replaces it.
                </p>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={busy === 'cams'}
                onClick={() =>
                  void run(
                    'cams',
                    async () => {
                      setCamsPassword(await casService.createCamsPassword());
                      setCopyState('idle');
                    },
                    "Couldn't create a password. Try again.",
                  )
                }
              >
                {id.hasCamsPassword || camsPassword ? 'New CAMS password' : 'Create CAMS password'}
              </Button>
              <a
                href={CAMS_CAS_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm text-cp-accent underline underline-offset-2"
              >
                Open CAMS <AppIcon name="external" size={14} />
              </a>
            </div>
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const p = ownPassword.trim();
                if (!isValidCamsPassword(p)) return;
                void run(
                  'own',
                  async () => {
                    await casService.saveOwnCamsPassword(p);
                    setOwnPassword('');
                    setCamsPassword(null);
                    onChanged?.(
                      status.gmail.connected
                        ? 'CAMS password saved. CAMS statements in your email will open with it.'
                        : 'CAMS password saved. Connect Gmail or upload the statement.',
                    );
                    if (status.gmail.connected) await casService.syncCasEmail().catch(() => undefined);
                  },
                  "Couldn't save the password. Try again.",
                );
              }}
            >
              <label className="flex flex-col gap-1 text-xs text-cp-muted">
                Or save the password you used on CAMS
                <input
                  type="password"
                  autoComplete="off"
                  value={ownPassword}
                  onChange={(e) => setOwnPassword(e.target.value)}
                  className={field}
                  aria-invalid={ownPassword.length > 0 && !isValidCamsPassword(ownPassword.trim())}
                />
              </label>
              <Button type="submit" size="sm" variant="secondary" loading={busy === 'own'} disabled={!isValidCamsPassword(ownPassword.trim())}>
                Save password
              </Button>
              {ownPassword.length > 0 && !isValidCamsPassword(ownPassword.trim()) ? (
                <p className="w-full text-xs text-cp-muted">
                  CAMS passwords are 8-15 letters and digits, start with a letter, and have a capital, a digit and one of @ # $ * _.
                </p>
              ) : null}
              {id.hasCamsPassword && !camsPassword ? (
                <p className="w-full text-xs text-cp-muted">A CAMS password is saved. Saving another replaces it.</p>
              ) : null}
            </form>
          </div>

          <div className="space-y-2">
            <p className="font-medium text-cp-text">Upload a CAS PDF</p>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-xs text-cp-muted">
                Statement (PDF, up to 4 MB)
                <input
                  ref={fileInput}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setFile(e.target.files?.[0] ?? null)}
                  className="text-sm text-cp-text"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-cp-muted">
                Password (if not your PAN)
                <input
                  type="password"
                  autoComplete="off"
                  value={filePassword}
                  onChange={(e) => setFilePassword(e.target.value)}
                  className={field}
                />
              </label>
              <Button type="button" size="sm" loading={busy === 'upload'} disabled={!file} onClick={() => void upload()}>
                Upload
              </Button>
            </div>
          </div>

          {current.length > 0 ? (
            <details>
              <summary className="cursor-pointer text-xs text-cp-muted">Recent statements</summary>
              <ul className="mt-2 space-y-1 text-xs" aria-label="Recent statements">
                {current.slice(0, 10).map((i) => (
                  <li key={i.id} className="flex flex-wrap justify-between gap-2">
                    <span className="text-cp-text">{importLabel(i)}</span>
                    <span className="flex items-center gap-2">
                      <span className={i.status === 'wrong_password' || i.status === 'failed' ? 'text-cp-loss' : 'text-cp-muted'}>
                        {STATUS_TEXT[i.status] ?? i.status}
                      </span>
                      {DISMISSABLE.has(i.status) ? (
                        <button
                          type="button"
                          className="text-cp-muted underline underline-offset-2 hover:text-cp-text"
                          aria-label={`Dismiss ${importLabel(i)}`}
                          disabled={busy !== null}
                          onClick={() => void dismiss(i.id)}
                        >
                          Dismiss
                        </button>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {supersededCount > 0 ? (
            <details data-testid="cas-superseded">
              <summary className="cursor-pointer text-xs text-cp-muted">
                {supersededCount} older email{supersededCount === 1 ? '' : 's'} couldn't be opened. Nothing to do: a newer
                statement is imported.
              </summary>
              <p className="mt-2 text-xs text-cp-muted">
                Each CAMS or KFintech request has its own password, so old emails stay locked. They don't change your
                holdings. Upload one with its password only if you want its old transactions.
              </p>
              <ul className="mt-2 space-y-1 text-xs" aria-label="Older emails">
                {superseded.map((i) => (
                  <li key={i.id} className="flex flex-wrap justify-between gap-2">
                    <span className="text-cp-muted">{importLabel(i)}</span>
                    <button
                      type="button"
                      className="text-cp-muted underline underline-offset-2 hover:text-cp-text"
                      aria-label={`Dismiss ${importLabel(i)}`}
                      disabled={busy !== null}
                      onClick={() => void dismiss(i.id)}
                    >
                      Dismiss
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {status.otherInvestorStatements > 0 ? (
            <p className="text-xs text-cp-muted">
              {status.otherInvestorStatements} statement{status.otherInvestorStatements === 1 ? '' : 's'} in your inbox for
              another PAN (for example an HUF or family member) skipped.
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2 border-t border-cp-border pt-3">
            {status.gmail.connected && !status.gmail.needsReconnect ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={busy === 'sync'}
                icon={<AppIcon name="mail" size={16} />}
                onClick={() =>
                  void run(
                    'sync',
                    async () => {
                      await casService.syncCasEmail();
                      onChanged?.('Checking your email for CAS statements. New holdings appear in a minute or two.');
                    },
                    "Couldn't check email. Try again.",
                  )
                }
              >
                Check email now
              </Button>
            ) : null}
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>
              Change PAN or details
            </Button>
            {confirmRemove ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  loading={busy === 'remove'}
                  onClick={() =>
                    void run(
                      'remove',
                      async () => {
                        await casService.deleteCasIdentity();
                        setConfirmRemove(false);
                        onChanged?.('India statements, accounts and holdings removed.');
                      },
                      "Couldn't remove. Try again.",
                    )
                  }
                >
                  Confirm remove
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmRemove(false)}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmRemove(true)}>
                Remove
              </Button>
            )}
          </div>
        </div>
      )}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
    </ConnectionRow>
  );
}
