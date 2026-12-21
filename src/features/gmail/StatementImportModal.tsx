import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { AppIcon } from '@/design/Icons';
import { friendlyError } from './friendlyError';
import { gmailService } from '@/services/gmail';
import {
  MAX_PDF_BYTES,
  MAX_STATEMENT_ROWS,
  type SpendingAccount,
  type StatementAccountInput,
  type StatementAccountType,
  type StatementImportResult,
  type StatementRow,
} from './contract';
import { csvToRows, guessMapping, looksLikeHeader, parseCsv, type CsvMapping, type DateOrder } from './statementCsv';

interface StatementImportModalProps {
  open: boolean;
  onClose: () => void;
  /** Rows were imported; the page can refresh. */
  onImported: (result: StatementImportResult) => void;
}

type NewAccount = { bankName: string; accountType: StatementAccountType; last4: string; currency: string };

const POLL_MS = 3000;
const POLL_LIMIT_MS = 6 * 60_000;
const field =
  'rounded-cp border border-cp-border bg-cp-canvas px-2.5 py-2 text-sm text-cp-text focus:border-cp-accent focus:outline-none';

async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function accountLabel(a: SpendingAccount): string {
  const via = a.source === 'plaid' ? 'Plaid' : a.source === 'gmail' ? 'Gmail' : 'statement';
  return `${a.name ?? a.institution}${a.last4 ? ` ••${a.last4}` : ''} (${a.currency}, ${via})`;
}

/**
 * Import past transactions from a statement: a CSV export (read in the
 * browser) or a PDF (read on the server). Rows already in CapitalPulse from
 * Plaid or Gmail are matched and counted once.
 */
export function StatementImportModal({ open, onClose, onImported }: StatementImportModalProps) {
  const [rows, setRows] = useState<StatementRow[] | null>(null);
  const [csv, setCsv] = useState<{ header: string[]; data: string[][] } | null>(null);
  const [mapping, setMapping] = useState<CsvMapping | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [accounts, setAccounts] = useState<SpendingAccount[]>([]);
  const [accountId, setAccountId] = useState<string>('new');
  const [newAccount, setNewAccount] = useState<NewAccount>({ bankName: '', accountType: 'credit_card', last4: '', currency: 'CAD' });
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<StatementImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    gmailService
      .listSpendingAccounts()
      .then((list) => {
        if (ctrl.signal.aborted) return;
        setAccounts(list);
        if (list[0]) setAccountId(list[0].id);
      })
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [open]);

  useEffect(() => () => pollAbort.current?.abort(), []);

  const csvResult = useMemo(() => (csv && mapping ? csvToRows(csv.data, mapping) : null), [csv, mapping]);
  const previewRows = csvResult?.rows ?? rows;

  const reset = () => {
    pollAbort.current?.abort();
    setRows(null);
    setCsv(null);
    setMapping(null);
    setPdfBusy(false);
    setResult(null);
    setError(null);
  };

  const close = () => {
    reset();
    onClose();
  };

  const onCsv = async (file: File) => {
    reset();
    const all = parseCsv(await file.text());
    const first = all[0];
    if (!first) {
      setError('That file has no rows.');
      return;
    }
    const hasHeader = looksLikeHeader(first);
    const header = hasHeader ? first : first.map((_, i) => `Column ${i + 1}`);
    const data = hasHeader ? all.slice(1) : all;
    setCsv({ header, data });
    setMapping(guessMapping(header, data.slice(0, 50)));
  };

  const onPdf = async (file: File) => {
    reset();
    if (file.size > MAX_PDF_BYTES) {
      setError('PDF must be 4 MB or smaller. Try one statement period at a time.');
      return;
    }
    setPdfBusy(true);
    const ctrl = new AbortController();
    pollAbort.current = ctrl;
    try {
      const jobId = await gmailService.uploadStatementPdf(file.name, await fileToBase64(file));
      const started = Date.now();
      while (!ctrl.signal.aborted) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        if (ctrl.signal.aborted) return;
        const job = await gmailService.getStatementPdfJob(jobId, ctrl.signal);
        if (job.status === 'done' && job.statement) {
          const s = job.statement;
          setRows(s.rows);
          setAccountId(
            accounts.find((a) => s.last4 && a.last4 === s.last4)?.id ?? (accounts[0]?.id ?? 'new'),
          );
          setNewAccount({
            bankName: s.bankName ?? '',
            accountType: s.accountType ?? 'credit_card',
            last4: s.last4 ?? '',
            currency: s.currency ?? 'CAD',
          });
          break;
        }
        if (job.status === 'error') {
          setError(job.error ?? "Couldn't read that PDF. Try a CSV export instead.");
          break;
        }
        if (Date.now() - started > POLL_LIMIT_MS) {
          setError('Reading the PDF is taking too long. Try again, or use a CSV export.');
          break;
        }
      }
    } catch (e: unknown) {
      if (!ctrl.signal.aborted) setError(friendlyError(e, "Couldn't read that PDF. Try a CSV export instead."));
    } finally {
      setPdfBusy(false);
    }
  };

  const accountInput = (): StatementAccountInput | null => {
    if (accountId !== 'new') return { accountId };
    const bankName = newAccount.bankName.trim();
    const last4 = newAccount.last4.trim();
    const currency = newAccount.currency.trim().toUpperCase();
    if (!bankName || (last4 && !/^\d{4}$/.test(last4)) || !/^[A-Z]{3}$/.test(currency)) return null;
    return { bankName, accountType: newAccount.accountType, last4: last4 || null, currency };
  };

  const doImport = async () => {
    if (!previewRows || previewRows.length === 0) return;
    const account = accountInput();
    if (!account) {
      setError('Give the bank name, a 3-letter currency, and the last 4 digits (or leave them empty).');
      return;
    }
    setError(null);
    setImporting(true);
    try {
      const r = await gmailService.importStatement(account, previewRows);
      setResult(r);
      onImported(r);
    } catch (e: unknown) {
      setError(friendlyError(e, "Couldn't import the statement. Try again."));
    } finally {
      setImporting(false);
    }
  };

  const tooMany = (previewRows?.length ?? 0) > MAX_STATEMENT_ROWS;
  const debits = previewRows?.filter((r) => r.direction === 'debit') ?? [];
  const credits = previewRows?.filter((r) => r.direction === 'credit') ?? [];

  const setMap = (patch: Partial<CsvMapping>) => setMapping((m) => (m ? { ...m, ...patch } : m));
  const columnSelect = (label: string, value: number | null, onChange: (v: number | null) => void, optional = false) => (
    <label className="flex flex-col gap-1 text-xs text-cp-muted">
      {label}
      <select
        className={field}
        value={value ?? -1}
        onChange={(e) => onChange(Number(e.target.value) < 0 ? null : Number(e.target.value))}
      >
        {optional ? <option value={-1}>(none)</option> : null}
        {csv?.header.map((h, i) => (
          <option key={i} value={i}>
            {h || `Column ${i + 1}`}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <Modal open={open} onClose={close}>
      <div
        className="max-h-[calc(100vh-2rem)] w-[min(720px,calc(100vw-2rem))] overflow-y-auto rounded-cp-md border border-cp-border bg-cp-card p-6"
        aria-labelledby="import-statement-title"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="import-statement-title" className="text-xl font-medium tracking-tight text-cp-text">
              Import a statement
            </h2>
            <p className="mt-1 text-sm text-cp-muted">
              Fill in history that alert emails missed. Download a CSV or PDF statement from your bank's website.
              Transactions already in CapitalPulse are matched and counted once.
            </p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="text-cp-muted hover:text-cp-text">
            <AppIcon name="close" size={18} />
          </button>
        </div>

        {result ? (
          <div role="status" className="rounded-cp border border-cp-border bg-cp-canvas p-4">
            <p className="text-sm font-medium text-cp-text">
              Imported {result.imported} transaction(s).
              {result.skipped ? ` ${result.skipped} were already imported.` : ''}
              {result.duplicatesFlagged ? ` ${result.duplicatesFlagged} matched rows from Plaid or Gmail.` : ''}
            </p>
            <div className="mt-3 flex gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={reset}>
                Import another
              </Button>
              <Button type="button" size="sm" onClick={close}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-3">
              <label className="flex cursor-pointer items-center gap-2 rounded-cp border border-cp-border px-3 py-2 text-sm text-cp-text hover:border-cp-border-strong">
                <AppIcon name="csv" size={16} className="text-cp-muted" />
                Choose CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  data-testid="csv-input"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void onCsv(f);
                  }}
                />
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-cp border border-cp-border px-3 py-2 text-sm text-cp-text hover:border-cp-border-strong">
                <AppIcon name="file" size={16} className="text-cp-muted" />
                Choose PDF
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="sr-only"
                  data-testid="pdf-input"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void onPdf(f);
                  }}
                />
              </label>
            </div>
            <p className="mt-2 text-xs text-cp-muted">
              CSV is read in your browser. A PDF is read by CapitalPulse's AI on our server, then deleted; unlock
              password-protected PDFs first.
            </p>

            {pdfBusy ? (
              <p role="status" className="mt-4 flex items-center gap-2 text-sm text-cp-text">
                <AppIcon name="spinner" size={16} className="animate-spin text-cp-accent" />
                Reading the PDF. This can take a minute…
              </p>
            ) : null}

            {csv && mapping ? (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="csv-mapping">
                {columnSelect('Date column', mapping.date, (v) => setMap({ date: v ?? 0 }))}
                {columnSelect('Description column', mapping.description, (v) => setMap({ description: v ?? 0 }))}
                <label className="flex flex-col gap-1 text-xs text-cp-muted">
                  Date format
                  <select
                    className={field}
                    value={mapping.dateOrder}
                    onChange={(e) => setMap({ dateOrder: e.target.value as DateOrder })}
                  >
                    <option value="YMD">Year-month-day</option>
                    <option value="MDY">Month/day/year</option>
                    <option value="DMY">Day/month/year</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-cp-muted">
                  Amounts are in
                  <select
                    className={field}
                    value={mapping.amount != null ? 'one' : 'two'}
                    onChange={(e) =>
                      setMap(
                        e.target.value === 'one'
                          ? { amount: mapping.debit ?? 0, debit: null, credit: null }
                          : { amount: null, debit: mapping.amount ?? 0, credit: mapping.amount ?? 0 },
                      )
                    }
                  >
                    <option value="one">One column</option>
                    <option value="two">Separate out / in columns</option>
                  </select>
                </label>
                {mapping.amount != null ? (
                  <>
                    {columnSelect('Amount column', mapping.amount, (v) => setMap({ amount: v ?? 0 }))}
                    <label className="flex flex-col gap-1 text-xs text-cp-muted">
                      Spending shows as
                      <select
                        className={field}
                        value={mapping.negativeIsSpend ? 'neg' : 'pos'}
                        onChange={(e) => setMap({ negativeIsSpend: e.target.value === 'neg' })}
                      >
                        <option value="neg">Negative (-12.50)</option>
                        <option value="pos">Positive (12.50)</option>
                      </select>
                    </label>
                  </>
                ) : (
                  <>
                    {columnSelect('Money out column', mapping.debit, (v) => setMap({ debit: v }), true)}
                    {columnSelect('Money in column', mapping.credit, (v) => setMap({ credit: v }), true)}
                  </>
                )}
              </div>
            ) : null}

            {previewRows ? (
              <div className="mt-5">
                <p className="text-sm text-cp-text" data-testid="preview-summary">
                  {previewRows.length} transaction(s): {debits.length} money out, {credits.length} money in.
                  {csvResult && csvResult.skipped.length > 0
                    ? ` ${csvResult.skipped.length} row(s) couldn't be read (check the date format and columns).`
                    : ''}
                </p>
                {tooMany ? (
                  <p className="mt-1 text-sm text-cp-loss">At most {MAX_STATEMENT_ROWS} rows per import. Split the file.</p>
                ) : null}
                <div className="mt-2 max-h-56 overflow-y-auto rounded-cp border border-cp-border">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-cp-canvas text-cp-muted">
                      <tr>
                        <th className="px-2 py-1.5 font-medium">Date</th>
                        <th className="px-2 py-1.5 font-medium">Description</th>
                        <th className="px-2 py-1.5 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cp-border text-cp-text">
                      {previewRows.slice(0, 50).map((r, i) => (
                        <tr key={i}>
                          <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">{r.date}</td>
                          <td className="max-w-[18rem] truncate px-2 py-1.5">{r.description}</td>
                          <td className={`whitespace-nowrap px-2 py-1.5 text-right tabular-nums ${r.direction === 'credit' ? 'text-cp-gain' : ''}`}>
                            {r.direction === 'credit' ? '+' : '−'}
                            {r.amount.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {previewRows.length > 50 ? (
                  <p className="mt-1 text-xs text-cp-muted">Showing the first 50.</p>
                ) : null}

                <div className="mt-5">
                  <label className="flex flex-col gap-1 text-xs text-cp-muted">
                    Account
                    <select
                      className={field}
                      value={accountId}
                      onChange={(e) => setAccountId(e.target.value)}
                      data-testid="account-select"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {accountLabel(a)}
                        </option>
                      ))}
                      <option value="new">A new account…</option>
                    </select>
                  </label>
                  {accountId === 'new' ? (
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <label className="col-span-2 flex flex-col gap-1 text-xs text-cp-muted">
                        Bank name
                        <input
                          className={field}
                          value={newAccount.bankName}
                          onChange={(e) => setNewAccount({ ...newAccount, bankName: e.target.value })}
                          placeholder="RBC"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-cp-muted">
                        Type
                        <select
                          className={field}
                          value={newAccount.accountType}
                          onChange={(e) => setNewAccount({ ...newAccount, accountType: e.target.value as StatementAccountType })}
                        >
                          <option value="credit_card">Credit card</option>
                          <option value="checking">Chequing</option>
                          <option value="savings">Savings</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-cp-muted">
                        Last 4
                        <input
                          className={field}
                          inputMode="numeric"
                          maxLength={4}
                          value={newAccount.last4}
                          onChange={(e) => setNewAccount({ ...newAccount, last4: e.target.value.replace(/\D/g, '') })}
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-cp-muted">
                        Currency
                        <input
                          className={field}
                          maxLength={3}
                          value={newAccount.currency}
                          onChange={(e) => setNewAccount({ ...newAccount, currency: e.target.value.toUpperCase() })}
                        />
                      </label>
                    </div>
                  ) : null}
                  <p className="mt-2 text-xs text-cp-muted">
                    Transfers, card payments and deposits are kept but not counted as spending.
                  </p>
                </div>

                <div className="mt-4">
                  <Button
                    type="button"
                    size="sm"
                    loading={importing}
                    disabled={previewRows.length === 0 || tooMany}
                    onClick={() => void doImport()}
                  >
                    Import {previewRows.length} transaction(s)
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}

        {error ? (
          <p role="alert" className="mt-3 text-sm text-cp-loss">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
