import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { AppIcon } from '@/design/Icons';
import { ConnectionRow } from '@/features/connections/ConnectionTable';
import { friendlyError } from '@/features/gmail/friendlyError';
import { casService } from '@/services/cas';
import { CAMS_CAS_URL, MAX_CAS_PDF_BYTES, type CasAccount, type CasImport, type CasStatus } from './contract';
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
  const who = i.issuer ? ISSUER[i.issuer] ?? i.issuer : i.source === 'upload' ? 'Upload' : 'Email';
  const period = i.periodTo ? ` to ${fmtDate(i.periodTo)}` : '';
  return `${who}${period}`;
}

/** Connections → Investments: India holdings from CAS statements. */
export function CasCard({ refreshTrigger = 0, onChanged }: CasCardProps) {
  const [status, setStatus] = useState<CasStatus | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [camsPassword, setCamsPassword] = useState<string | null>(null);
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
  const pending = status.accounts.filter((a) => a.coveredBy === 'pending');
  const holdings = covered.reduce((n, a) => n + a.holdings, 0);
  const attention = status.attention.length > 0 || status.gmail.needsReconnect;
  const noEmailPath = !status.gmail.connected || status.attention.includes('no_statements_found') || status.attention.includes('statements_stale');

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
                      {a.kind === 'demat' ? (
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
              today, <strong>With zero balance folios</strong>, enter the email CapitalPulse reads, and use the password below.
              CAMS emails the PDF within minutes.
            </p>
            {camsPassword ? (
              <p className="text-xs text-cp-text" data-testid="cams-password">
                Password: <code className="select-all rounded bg-cp-canvas px-1.5 py-0.5 font-mono">{camsPassword}</code>{' '}
                <button
                  type="button"
                  className="text-cp-accent underline underline-offset-2"
                  onClick={() => void copyText(camsPassword).then((ok) => setCopyState(ok ? 'copied' : 'failed'))}
                >
                  {copyState === 'copied' ? 'Copied' : 'Copy'}
                </button>
                {copyState === 'failed' ? (
                  <span className="ml-2 text-cp-loss" role="status">
                    Couldn't copy. Select the password and copy it.
                  </span>
                ) : null}
                <span className="block text-cp-muted">Shown once. A new one replaces it.</span>
              </p>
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

          {status.imports.length > 0 ? (
            <details>
              <summary className="cursor-pointer text-xs text-cp-muted">Recent statements</summary>
              <ul className="mt-2 space-y-1 text-xs" aria-label="Recent statements">
                {status.imports.slice(0, 10).map((i) => (
                  <li key={i.id} className="flex flex-wrap justify-between gap-2">
                    <span className="text-cp-text">{importLabel(i)}</span>
                    <span className={i.status === 'wrong_password' || i.status === 'failed' ? 'text-cp-loss' : 'text-cp-muted'}>
                      {STATUS_TEXT[i.status] ?? i.status}
                    </span>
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
