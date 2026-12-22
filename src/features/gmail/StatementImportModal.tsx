import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { AppIcon } from '@/design/Icons';
import { formatCurrency } from '@/utils/formatters';
import { friendlyError } from './friendlyError';
import { StatementReview } from './StatementReview';
import { gmailService } from '@/services/gmail';
import {
  MAX_PDF_BYTES,
  MAX_STATEMENT_ROWS,
  type PdfStatement,
  type SpendingAccount,
  type StatementAccountInput,
  type StatementAccountType,
  type StatementImportResult,
  type StatementRow,
} from './contract';
import { csvToRows, guessMapping, looksLikeHeader, parseCsv, type CsvMapping, type DateOrder } from './statementCsv';
import {
  columnShapes,
  detectProfile,
  formatKey,
  headerIsShareable,
  last4FromFileName,
  profileById,
  type BankProfile,
  type ProfileGroup,
} from './bankProfiles';
import { catalogEntry, statementBanks } from '@/features/connections/catalog';
import { useCatalog } from '@/features/connections/useCatalog';
import type { SavedCsvMapping } from '@/services/gmail';

/** An institution id (Add connection list) or 'other'. */
export type StatementBankChoice = string;

interface StatementImportModalProps {
  open: boolean;
  onClose: () => void;
  /** Rows were imported; the page can refresh. */
  onImported: (result: StatementImportResult) => void;
  /** Skip the bank chooser (Add connection already knows the bank). */
  initialBank?: StatementBankChoice;
}

type NewAccount = { bankName: string; accountType: StatementAccountType; last4: string; currency: string };

const EMPTY_ACCOUNT: NewAccount = { bankName: '', accountType: 'credit_card', last4: '', currency: 'CAD' };

const POLL_MS = 3000;
/** Wall clock for the PDF poll loop (an event handler, not render). */
const nowMs = () => Date.now();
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
  const via = a.source === 'plaid' ? 'Plaid' : a.source === 'gmail' ? 'Gmail' : a.source === 'shortcut' ? 'iPhone' : 'statement';
  return `${a.name ?? a.institution}${a.last4 ? ` ••${a.last4}` : ''} (${a.currency}, ${via})`;
}

/**
 * Import past transactions from a statement: a CSV export (read in the
 * browser) or a PDF (read on the server). Rows already in CapitalPulse from
 * Plaid or Gmail are matched and counted once.
 */
/** An existing account for this bank group: same last 4 (when known) and bank name. */
function matchAccount(accounts: SpendingAccount[], g: ProfileGroup): string {
  const bank = g.account.bankName.toLowerCase();
  const sameBank = (a: SpendingAccount) => a.institution.toLowerCase().includes(bank) && a.currency === g.account.currency;
  const hit = g.account.last4
    ? (accounts.find((a) => a.last4 === g.account.last4 && a.currency === g.account.currency) ??
      // Imported earlier without its number.
      (g.needsLast4 ? accounts.find((a) => sameBank(a) && a.last4 == null && a.source === 'statement') : undefined))
    : accounts.filter(sameBank).length === 1
      ? accounts.find(sameBank)
      : undefined;
  return hit?.id ?? 'new';
}

/** The dialog scrolls on a phone: a message under the button must not appear off screen. */
function showInView(element: HTMLElement | null) {
  element?.scrollIntoView?.({ block: 'nearest' });
}

export function StatementImportModal({ open, onClose, onImported, initialBank }: StatementImportModalProps) {
  const [bank, setBank] = useState<StatementBankChoice | null>(initialBank ?? null);
  const [profileGroups, setProfileGroups] = useState<{ profile: BankProfile; groups: ProfileGroup[]; skipped: number } | null>(null);
  const [groupAccounts, setGroupAccounts] = useState<string[]>([]);
  const [savedMappings, setSavedMappings] = useState<SavedCsvMapping[]>([]);
  const [mappingNote, setMappingNote] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [rows, setRows] = useState<StatementRow[] | null>(null);
  const [csv, setCsv] = useState<{ header: string[]; data: string[][] } | null>(null);
  const [mapping, setMapping] = useState<CsvMapping | null>(null);
  const [pdfCheck, setPdfCheck] = useState<PdfStatement['check'] | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [accounts, setAccounts] = useState<SpendingAccount[]>([]);
  /** The latest account list, awaited so a file picked before it arrives still finds its card. */
  const accountsLoad = useRef<Promise<SpendingAccount[]>>(Promise.resolve([]));
  const [accountId, setAccountId] = useState<string>('new');
  const [newAccount, setNewAccount] = useState<NewAccount>(EMPTY_ACCOUNT);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<StatementImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    accountsLoad.current = gmailService.listSpendingAccounts().catch(() => []);
    void accountsLoad.current.then((list) => {
      if (!ctrl.signal.aborted) setAccounts(list);
    });
    gmailService
      .listCsvMappings()
      .then((m) => {
        if (!ctrl.signal.aborted) setSavedMappings(m);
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
    setProfileGroups(null);
    setGroupAccounts([]);
    setMappingNote(null);
    setPdfCheck(null);
    setAccountId('new');
    setNewAccount(EMPTY_ACCOUNT);
    setPdfBusy(false);
    setResult(null);
    setError(null);
  };

  const close = () => {
    reset();
    setBank(initialBank ?? null);
    onClose();
  };

  const catalog = useCatalog(open);
  const banks = statementBanks(catalog.entries);
  const entry = bank && bank !== 'other' ? catalogEntry(bank, catalog.entries) : null;
  const profile = profileById(entry?.statementProfile);
  const bankName = entry?.name ?? profile?.name ?? null;

  const onCsv = async (file: File) => {
    reset();
    const all = parseCsv(await file.text());
    const loaded = await accountsLoad.current;
    const first = all[0];
    if (!first) {
      setError('That file has no rows.');
      return;
    }
    const hasHeader = looksLikeHeader(first);
    const header = hasHeader ? first : first.map((_, i) => `Column ${i + 1}`);
    const data = hasHeader ? all.slice(1) : all;
    // Known bank export: fixed rules, no column screen.
    const known = hasHeader ? detectProfile(header) : null;
    if (known) {
      const read = known.convert(header, data);
      // Some downloads leave the card number out; the file name may have it.
      const fileLast4 = read.groups.length === 1 ? last4FromFileName(file.name) : null;
      const converted = {
        ...read,
        groups: read.groups.map((g) => (g.account.last4 ? g : { ...g, needsLast4: true, account: { ...g.account, last4: fileLast4 } })),
      };
      // Show the institution this file came from, when the list knows it.
      const from = banks.find((b) => b.statementProfile === known.id);
      if (from && from.id !== bank) setBank(from.id);
      setProfileGroups({ profile: known, ...converted });
      setGroupAccounts(converted.groups.map((g) => matchAccount(loaded, g)));
      return;
    }
    setCsv({ header, data });
    // Never default to an unrelated account: rows would land on the wrong card.
    const fileLast4 = last4FromFileName(file.name);
    const sameCard = fileLast4 ? loaded.filter((a) => a.last4 === fileLast4) : [];
    if (sameCard.length === 1) setAccountId(sameCard[0]!.id);
    setNewAccount({ ...EMPTY_ACCOUNT, bankName: bankName ?? '', last4: fileLast4 ?? '' });
    const saved = hasHeader ? savedMappings.find((m) => m.formatKey === formatKey(header)) : undefined;
    if (saved) {
      setMapping(saved.mapping);
      setMappingNote(`Using the columns you confirmed last time for ${saved.bankName}.`);
    } else {
      setMapping(guessMapping(header, data.slice(0, 50)));
      if (profile && bankName) setMappingNote(`This doesn't look like a ${bankName} download. Check the columns below.`);
    }
  };

  const suggestColumns = async () => {
    if (!csv) return;
    setAiBusy(true);
    setError(null);
    try {
      const m = await gmailService.suggestCsvMapping(csv.header, columnShapes(csv.header.length, csv.data.slice(0, 50)));
      setMapping(m);
      setMappingNote('Columns suggested. Check the preview before importing.');
    } catch (e: unknown) {
      setError(friendlyError(e, "Couldn't work out the columns. Pick them yourself."));
    } finally {
      setAiBusy(false);
    }
  };

  /** The last 4 typed for a file that has no card number. */
  const setGroupLast4 = (index: number, value: string) => {
    if (!profileGroups) return;
    const last4 = value.replace(/\D/g, '').slice(0, 4);
    const groups = profileGroups.groups.map((g, i) => (i === index ? { ...g, account: { ...g.account, last4: last4 || null } } : g));
    setProfileGroups({ ...profileGroups, groups });
    if (last4.length === 4) setGroupAccounts((prev) => prev.map((v, i) => (i === index ? matchAccount(accounts, groups[index]!) : v)));
  };

  /** Fresh accounts, so the result can show how everything matches up. */
  const refreshAccounts = () =>
    gmailService
      .listSpendingAccounts()
      .then((list) => {
        accountsLoad.current = Promise.resolve(list);
        setAccounts(list);
      })
      .catch(() => undefined);

  const groupInput = (g: ProfileGroup, choice: string): StatementAccountInput =>
    choice !== 'new' ? { accountId: choice } : { ...g.account };

  const importGroups = async () => {
    if (!profileGroups) return;
    const badLast4 = profileGroups.groups.some(
      (g, i) => (groupAccounts[i] ?? 'new') === 'new' && g.account.last4 != null && g.account.last4.length !== 4,
    );
    if (badLast4) {
      setError('Give all 4 of the last digits, or leave them empty.');
      return;
    }
    setError(null);
    setImporting(true);
    const total: StatementImportResult = { imported: 0, skipped: 0, duplicatesFlagged: 0, accountId: '' };
    try {
      for (const [i, g] of profileGroups.groups.entries()) {
        if (g.rows.length === 0) continue;
        const r = await gmailService.importStatement(groupInput(g, groupAccounts[i] ?? 'new'), g.rows);
        total.imported += r.imported;
        total.skipped += r.skipped;
        total.duplicatesFlagged += r.duplicatesFlagged;
        total.accountId = r.accountId;
      }
      await refreshAccounts();
      setResult(total);
      onImported(total);
    } catch (e: unknown) {
      setError(friendlyError(e, "Couldn't import the statement. Try again."));
    } finally {
      setImporting(false);
    }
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
      const started = nowMs();
      while (!ctrl.signal.aborted) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        if (ctrl.signal.aborted) return;
        const job = await gmailService.getStatementPdfJob(jobId, ctrl.signal);
        if (job.status === 'done' && job.statement) {
          const s = job.statement;
          setRows(s.rows);
          setPdfCheck(s.check ?? null);
          const loaded = await accountsLoad.current;
          if (ctrl.signal.aborted) return;
          const sameCard = loaded.filter((a) => s.last4 && a.last4 === s.last4 && (!s.currency || a.currency === s.currency));
          setAccountId((sameCard.find((a) => a.accountType === s.accountType) ?? sameCard[0])?.id ?? 'new');
          setNewAccount({
            bankName: s.bankName ?? bankName ?? '',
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
        if (nowMs() - started > POLL_LIMIT_MS) {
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
      await refreshAccounts();
      setResult(r);
      onImported(r);
      // Remember confirmed CSV columns for this format (best effort).
      if (csv && mapping && headerIsShareable(csv.header)) {
        const name = 'bankName' in account ? account.bankName : (accounts.find((a) => a.id === accountId)?.institution ?? 'Bank');
        void gmailService.saveCsvMapping(formatKey(csv.header), name.slice(0, 100), mapping).catch(() => undefined);
      }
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
              Fill in history that alerts missed. Transactions already in CapitalPulse are matched and counted once.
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
            <StatementReview accounts={accounts} />
            <div className="mt-3 flex gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={reset}>
                Import another
              </Button>
              <Button type="button" size="sm" onClick={close}>
                Done
              </Button>
            </div>
          </div>
        ) : bank == null ? (
          <div data-testid="bank-chooser">
            <p className="mb-3 text-sm text-cp-text">Which bank is the statement from?</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {banks.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setBank(p.id)}
                    className="flex w-full items-center gap-3 rounded-cp border border-cp-border px-3 py-3 text-left text-sm text-cp-text transition-colors hover:border-cp-accent"
                  >
                    <AppIcon name="bank" size={16} className="text-cp-muted" />
                    {p.name}
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => setBank('other')}
                  className="flex w-full items-center gap-3 rounded-cp border border-cp-border px-3 py-3 text-left text-sm text-cp-text transition-colors hover:border-cp-accent"
                >
                  <AppIcon name="csv" size={16} className="text-cp-muted" />
                  Another bank
                </button>
              </li>
            </ul>
          </div>
        ) : (
          <>
            {!csv && !rows && !profileGroups ? (
              <div className="mb-4 rounded-cp border border-cp-border bg-cp-canvas p-4" data-testid="download-steps">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-medium text-cp-text">
                    {entry?.statementSteps?.length && bankName ? `Get your ${bankName} CSV` : 'Get a CSV or PDF from your bank'}
                  </h3>
                  {!initialBank ? (
                    <button type="button" className="text-xs text-cp-accent underline underline-offset-2" onClick={() => setBank(null)}>
                      Change bank
                    </button>
                  ) : null}
                </div>
                {entry?.statementSteps?.length ? (
                  <>
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-cp-muted">
                      {entry.statementSteps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    {entry.statementNote ? <p className="mt-2 text-xs text-cp-muted">{entry.statementNote}</p> : null}
                  </>
                ) : (
                  <p className="mt-2 text-sm text-cp-muted">
                    Most banks have a Download or Export option next to the transactions list on their website. Choose
                    CSV if offered; otherwise a PDF statement works. You confirm the columns before anything is saved.
                  </p>
                )}
              </div>
            ) : null}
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

            {mappingNote ? (
              <p role="status" className="mt-4 text-sm text-cp-text" data-testid="mapping-note">
                {mappingNote}
              </p>
            ) : null}
            {csv && mapping && headerIsShareable(csv.header) && csv.header.some((h) => !/^Column \d+$/.test(h)) ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-cp-muted">
                <Button type="button" size="sm" variant="secondary" loading={aiBusy} onClick={() => void suggestColumns()}>
                  Suggest columns
                </Button>
                <span>Sends only the column names and a label like “date” or “money” for each. Never your transactions.</span>
              </div>
            ) : null}

            {profileGroups ? (
              <div className="mt-4" data-testid="profile-preview">
                <p className="text-sm text-cp-text" data-testid="preview-summary">
                  {profileGroups.profile.name} file:{' '}
                  {profileGroups.groups.reduce((n, g) => n + g.rows.length, 0)} transaction(s) in {profileGroups.groups.length}{' '}
                  account(s).
                  {profileGroups.skipped ? ` ${profileGroups.skipped} row(s) couldn't be read.` : ''}
                </p>
                <ul className="mt-3 space-y-3">
                  {profileGroups.groups.map((g, i) => (
                    <li key={g.label} className="rounded-cp border border-cp-border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium text-cp-text">{g.label}</span>
                        <span className="text-xs text-cp-muted">
                          {g.rows.filter((r) => r.direction === 'debit').length} out,{' '}
                          {g.rows.filter((r) => r.direction === 'credit').length} in
                        </span>
                      </div>
                      <label className="mt-2 flex flex-col gap-1 text-xs text-cp-muted">
                        Import into
                        <select
                          className={field}
                          value={groupAccounts[i] ?? 'new'}
                          data-testid={`group-account-${i}`}
                          onChange={(e) =>
                            setGroupAccounts((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))
                          }
                        >
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {accountLabel(a)}
                            </option>
                          ))}
                          <option value="new">New: {g.label}</option>
                        </select>
                      </label>
                      {g.needsLast4 && (groupAccounts[i] ?? 'new') === 'new' ? (
                        <label className="mt-2 flex flex-col gap-1 text-xs text-cp-muted">
                          Last 4 digits of the card (this file doesn't include them)
                          <input
                            className={field}
                            inputMode="numeric"
                            maxLength={4}
                            data-testid={`group-last4-${i}`}
                            value={g.account.last4 ?? ''}
                            onChange={(e) => setGroupLast4(i, e.target.value)}
                          />
                        </label>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-cp-muted">
                  Only the last 4 digits of account numbers are kept. Transfers between your accounts and card payments are kept but
                  not counted as spending.
                </p>
                <div className="mt-4">
                  <Button
                    type="button"
                    size="sm"
                    loading={importing}
                    disabled={profileGroups.groups.every((g) => g.rows.length === 0)}
                    onClick={() => void importGroups()}
                  >
                    Import {profileGroups.groups.reduce((n, g) => n + g.rows.length, 0)} transaction(s)
                  </Button>
                </div>
              </div>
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
                {pdfCheck?.status === 'match' ? (
                  <p className="mt-1 text-sm text-cp-muted">These add up to the balances printed on the statement.</p>
                ) : pdfCheck?.status === 'mismatch' ? (
                  <p role="alert" className="mt-1 text-sm text-cp-loss">
                    These don't add up to the statement's closing balance (off by{' '}
                    {formatCurrency(Math.abs(pdfCheck.difference ?? 0), newAccount.currency)}). A transaction may be missing or
                    misread. Compare with the PDF, or import a CSV instead.
                  </p>
                ) : pdfCheck ? (
                  <p className="mt-1 text-sm text-cp-muted">
                    The statement's balances couldn't be read, so check that no transaction is missing.
                  </p>
                ) : null}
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
                    Transfers between your accounts, card payments and deposits are kept but not counted as spending.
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
          <p ref={showInView} role="alert" className="mt-3 text-sm text-cp-loss">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
