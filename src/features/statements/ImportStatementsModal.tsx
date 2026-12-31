import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { AppIcon } from '@/design/Icons';
import { isApiError } from '@/lib/api/errors';
import { catalogEntry, type CatalogEntry } from '@/features/connections/catalog';
import { loadCatalog, useCatalog } from '@/features/connections/useCatalog';
import { friendlyError } from '@/features/gmail/friendlyError';
import type { CsvMapping } from '@/features/gmail/statementCsv';
import { gmailService } from '@/services/gmail';
import { statementImportService } from '@/services/statementImports';
import { ColumnsPanel } from './ColumnsPanel';
import { ImportDone } from './ImportDone';
import { ImportReview } from './ImportReview';
import { MAX_IMPORT_FILES, type AccountAnswer, type AccountKind, type ImportAccount, type StatementImport } from './contract';
import { columnsToAccounts, layoutKey, readStatementFile, readWithSaved, type PendingColumns, type SavedMapping } from './readFile';
import { accountTitle, fileErrorText, formatRange, formatWhen, kindLabel, plural } from './wording';

interface ImportStatementsModalProps {
  open: boolean;
  onClose: () => void;
  /** Something was saved or undone; the page can refresh. */
  onChanged: (message: string) => void;
  /** The bank the user came from in Add connection: shows where to download its file. Never required. */
  bankHint?: string;
  /** Continue an import that was started earlier. */
  resumeId?: string;
}

type Step = 'files' | 'review' | 'done';

/** A file on its way to the import, or waiting for something from the user. */
interface LocalFile {
  localId: string;
  name: string;
  state: 'working' | 'columns' | 'password' | 'error';
  message?: string;
  columns?: PendingColumns;
  pdfBase64?: string;
}

const POLL_MS = 2500;
const field =
  'rounded-cp border border-cp-border bg-cp-canvas px-2.5 py-2 text-sm text-cp-text focus:border-cp-accent focus:outline-none';

function errorCode(e: unknown): string | null {
  const code = (isApiError(e) ? (e.body as { error?: { code?: unknown } } | undefined) : undefined)?.error?.code;
  return typeof code === 'string' ? code : null;
}

let nextLocalId = 0;

/**
 * Import statements in three steps: add any number of files (no bank or
 * account question), review what was found and how it will count before
 * anything is saved, then see what was imported, with an undo.
 */
export function ImportStatementsModal({ open, onClose, onChanged, bankHint, resumeId }: ImportStatementsModalProps) {
  const [step, setStep] = useState<Step>('files');
  const [imp, setImp] = useState<StatementImport | null>(null);
  const [local, setLocal] = useState<LocalFile[]>([]);
  const [kinds, setKinds] = useState<AccountKind[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [showAllFiles, setShowAllFiles] = useState(false);
  const importId = useRef<Promise<string> | null>(null);
  const savedMappings = useRef<Promise<SavedMapping[]>>(Promise.resolve([]));
  const banks = useRef<Promise<CatalogEntry[]>>(Promise.resolve([]));
  /** Files are sent one after another, so a large drop doesn't flood the server. */
  const queue = useRef<Promise<void>>(Promise.resolve());
  const alive = useRef(true);

  const catalog = useCatalog(open && Boolean(bankHint));
  const hintEntry = bankHint ? catalogEntry(bankHint, catalog.entries) : null;

  const refresh = useCallback(async (): Promise<StatementImport | null> => {
    if (!importId.current) return null;
    const next = await statementImportService.getImport(await importId.current);
    if (alive.current) setImp(next);
    return next;
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    savedMappings.current = gmailService.listCsvMappings().catch(() => []);
    // Without the list a file is still read; its bank is asked instead of recognised.
    banks.current = loadCatalog().catch(() => []);
    statementImportService
      .listAccountKinds()
      .then((k) => {
        if (alive.current) setKinds(k);
      })
      .catch(() => undefined);
    if (resumeId) {
      importId.current = Promise.resolve(resumeId);
      refresh()
        .then((loaded) => {
          if (!alive.current || !loaded) return;
          setStep(loaded.status === 'applied' || loaded.status === 'applying' || loaded.status === 'undone' ? 'done' : 'files');
        })
        .catch(() => {
          if (alive.current) setError("Couldn't load that import. Close this and try again.");
        });
    }
  }, [open, resumeId, refresh]);

  // Files being read on the server, and a check or an import in progress, are polled.
  const waiting = imp != null && (imp.reading > 0 || imp.status === 'previewing' || imp.status === 'applying');
  useEffect(() => {
    if (!open || !waiting) return;
    const timer = setTimeout(() => {
      refresh().catch(() => undefined);
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [open, waiting, imp, refresh]);

  const patchLocal = (localId: string, patch: Partial<LocalFile> | null) =>
    setLocal((list) => (patch ? list.map((f) => (f.localId === localId ? { ...f, ...patch } : f)) : list.filter((f) => f.localId !== localId)));

  const ensureImport = () => {
    importId.current ??= statementImportService.createImport();
    importId.current.catch(() => {
      importId.current = null;
    });
    return importId.current;
  };

  /** Send one file, then show what the server made of it. */
  const send = async (localId: string, name: string, upload: (id: string) => Promise<unknown>) => {
    patchLocal(localId, { state: 'working', message: undefined });
    try {
      await upload(await ensureImport());
      await refresh();
      if (alive.current) patchLocal(localId, null);
    } catch (e: unknown) {
      if (!alive.current) return;
      const code = errorCode(e);
      if (code === 'PDF_PASSWORD' || code === 'PDF_PASSWORD_WRONG') {
        patchLocal(localId, { state: 'password', message: code === 'PDF_PASSWORD_WRONG' ? "That password didn't open the file." : undefined });
      } else {
        patchLocal(localId, { state: 'error', message: friendlyError(e, `Couldn't add ${name}. Try again.`) });
      }
    }
  };

  const addFiles = (picked: File[]) => {
    setError(null);
    const room = MAX_IMPORT_FILES - (imp?.files.length ?? 0) - local.length;
    const files = picked.slice(0, Math.max(0, room));
    if (files.length < picked.length) {
      setError(`One import holds up to ${MAX_IMPORT_FILES} files. Import these, then add the rest in another import.`);
    }
    const items = files.map((file) => ({ file, localId: `f${(nextLocalId += 1)}` }));
    setLocal((list) => [...list, ...items.map(({ file, localId }) => ({ localId, name: file.name, state: 'working' as const }))]);
    for (const { file, localId } of items) {
      queue.current = queue.current.then(async () => {
        if (!alive.current) return;
        let reading;
        try {
          const list = await banks.current;
          reading = await readStatementFile(file, {
            savedMappings: await savedMappings.current,
            bankHint: bankHint ? (catalogEntry(bankHint, list)?.name ?? null) : null,
            banks: list,
          });
        } catch {
          patchLocal(localId, { state: 'error', message: "This file couldn't be read." });
          return;
        }
        if (reading.type === 'error') patchLocal(localId, { state: 'error', message: reading.message });
        else if (reading.type === 'columns') patchLocal(localId, { state: 'columns', columns: reading.pending });
        else if (reading.type === 'pdf') {
          const data = reading.dataBase64;
          patchLocal(localId, { pdfBase64: data });
          await send(localId, file.name, (id) => statementImportService.addPdfFile(id, file.name, data));
        } else {
          const accounts = reading.accounts;
          await send(localId, file.name, (id) => statementImportService.addCsvFile(id, file.name, accounts));
        }
      });
    }
  };

  const confirmColumns = (f: LocalFile, mapping: CsvMapping, bankName: string | null) => {
    if (!f.columns) return;
    const answer: SavedMapping = { formatKey: layoutKey(f.columns), bankName: bankName ?? '', mapping };
    // Remembered for the next file with the same columns (best effort).
    savedMappings.current = savedMappings.current.then((list) => [answer, ...list.filter((m) => m.formatKey !== answer.formatKey)]);
    void gmailService.saveCsvMapping(answer.formatKey, answer.bankName.slice(0, 100), mapping).catch(() => undefined);
    const { accounts } = columnsToAccounts(f.columns, mapping, bankName);
    void send(f.localId, f.name, (id) => statementImportService.addCsvFile(id, f.name, accounts));
    // The same answer settles the other files of this layout that are waiting.
    for (const other of local) {
      if (other.localId === f.localId || other.state !== 'columns' || !other.columns || layoutKey(other.columns) !== answer.formatKey) continue;
      const read = readWithSaved(other.columns, answer);
      if (read) void send(other.localId, other.name, (id) => statementImportService.addCsvFile(id, other.name, read.accounts));
    }
  };

  const openWithPassword = (f: LocalFile, password: string) => {
    const data = f.pdfBase64;
    if (!data || !password) return;
    void send(f.localId, f.name, (id) => statementImportService.addPdfFile(id, f.name, data, password));
  };

  const removeServerFile = async (fileId: string) => {
    if (!importId.current) return;
    try {
      await statementImportService.removeFile(await importId.current, fileId);
      await refresh();
    } catch (e: unknown) {
      setError(friendlyError(e, "Couldn't remove the file. Try again."));
    }
  };

  /** Run a step that changes the import, then show the result. */
  const act = async (work: (id: string) => Promise<void>, failed: string): Promise<boolean> => {
    if (!importId.current) return false;
    setBusy(true);
    setError(null);
    try {
      await work(await importId.current);
      await refresh();
      return true;
    } catch (e: unknown) {
      if (alive.current) setError(friendlyError(e, failed));
      return false;
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const goReview = async () => {
    if (await act((id) => statementImportService.startPreview(id), "Couldn't check the import. Try again.")) setStep('review');
  };

  const answer = (account: ImportAccount, change: AccountAnswer) =>
    act(async (id) => {
      await statementImportService.answerAccount(id, account.partIds, change);
      await statementImportService.startPreview(id);
    }, "Couldn't save that. Try again.");

  const doImport = async () => {
    if (await act((id) => statementImportService.startApply(id), "Couldn't import the statements. Try again.")) setStep('done');
  };

  const undo = async () => {
    if (await act((id) => statementImportService.undoImport(id), "Couldn't undo the import. Try again.")) {
      onChanged('Import undone. Everything it added has been removed.');
    }
  };

  // Tell the page once, when the import has been saved.
  const announced = useRef<string | null>(null);
  useEffect(() => {
    if (imp?.status === 'applied' && imp.result && announced.current !== imp.id) {
      announced.current = imp.id;
      onChanged(`Statements imported: ${plural(imp.result.added, 'new transaction')}.`);
    }
  }, [imp, onChanged]);

  const startOver = () => {
    importId.current = null;
    announced.current = null;
    setImp(null);
    setLocal([]);
    setError(null);
    setStep('files');
  };

  const close = () => {
    startOver();
    onClose();
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    addFiles([...e.dataTransfer.files]);
  };

  const serverFiles = imp?.files ?? [];
  const working = local.filter((f) => f.state === 'working').length;
  const needYou = local.filter((f) => f.state === 'columns' || f.state === 'password').length;
  const readFiles = serverFiles.filter((f) => f.status === 'read').length;
  const paused = imp?.paused ?? 0;
  const total = serverFiles.length + local.length;
  const stillReading = working + (imp?.reading ?? 0);
  const canReview = readFiles > 0 && stillReading === 0 && (imp?.accounts.length ?? 0) > 0;
  const shownFiles = showAllFiles ? serverFiles : serverFiles.slice(0, 6);
  // A failed check or import drops back to the draft with a reason.
  const failed = imp?.errorCode === 'PREVIEW_FAILED' || imp?.errorCode === 'APPLY_FAILED' || imp?.errorCode === 'START_FAILED';
  const steps: Array<[Step, string]> = [
    ['files', 'Add files'],
    ['review', 'Review'],
    ['done', 'Done'],
  ];

  return (
    <Modal open={open} onClose={close}>
      <div
        className="max-h-[calc(100vh-2rem)] w-[min(760px,calc(100vw-2rem))] overflow-y-auto rounded-cp-md border border-cp-border bg-cp-card p-5 sm:p-6"
        aria-labelledby="import-statements-title"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="import-statements-title" className="text-xl font-medium tracking-tight text-cp-text">
              Import statements
            </h2>
            <ol className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Steps">
              {steps.map(([key, label], i) => (
                <li key={key} aria-current={step === key ? 'step' : undefined} className={step === key ? 'font-medium text-cp-text' : 'text-cp-muted'}>
                  {i + 1}. {label}
                </li>
              ))}
            </ol>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="text-cp-muted hover:text-cp-text">
            <AppIcon name="close" size={18} />
          </button>
        </div>

        {step === 'files' ? (
          <div data-testid="step-files">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={`flex cursor-pointer flex-col items-center gap-1 rounded-cp border border-dashed px-4 py-7 text-center transition-colors ${
                dragging ? 'border-cp-accent bg-cp-accent-soft' : 'border-cp-border-strong bg-cp-canvas hover:border-cp-accent'
              }`}
            >
              <AppIcon name="file" size={20} className="text-cp-muted" />
              <span className="text-sm font-medium text-cp-text">Drop statements here, or choose files</span>
              <span className="text-xs text-cp-muted">
                CSV or PDF, from any bank and any kind of account, as many as you have, in any order. You don't need to say what
                each one is.
              </span>
              <input
                type="file"
                multiple
                accept=".csv,.pdf,.txt,text/csv,application/pdf"
                className="sr-only"
                data-testid="statement-files"
                onChange={(e) => {
                  addFiles([...(e.target.files ?? [])]);
                  e.target.value = '';
                }}
              />
            </label>

            {hintEntry?.statementSteps?.length ? (
              <details className="mt-3 rounded-cp border border-cp-border px-3 py-2 text-sm" data-testid="download-steps">
                <summary className="cursor-pointer text-cp-text">Where to get a file from {hintEntry.name}</summary>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-cp-muted">
                  {hintEntry.statementSteps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
                {hintEntry.statementNote ? <p className="mt-2 text-xs text-cp-muted">{hintEntry.statementNote}</p> : null}
              </details>
            ) : null}

            {total > 0 ? (
              <p className="mt-4 text-sm text-cp-text" role="status" data-testid="files-progress">
                {stillReading > 0 ? `Reading ${plural(stillReading, 'file')} of ${total}. ` : `${plural(readFiles, 'file')} read. `}
                {needYou > 0 ? `${plural(needYou, 'file')} need${needYou === 1 ? 's' : ''} something from you. ` : ''}
                {paused > 0 ? `${plural(paused, 'file')} ${paused === 1 ? 'is' : 'are'} waiting to be read.` : ''}
              </p>
            ) : null}

            {imp && imp.accounts.length > 0 ? (
              <div className="mt-3" data-testid="found-accounts">
                <h3 className="text-sm font-medium text-cp-text">Accounts found</h3>
                <ul className="mt-1 divide-y divide-cp-border border-y border-cp-border">
                  {imp.accounts.map((a) => (
                    <li key={a.key} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2 text-sm">
                      <span className="text-cp-text">
                        {accountTitle(a)} <span className="text-cp-muted">· {kindLabel(a.kind, kinds)}</span>
                      </span>
                      <span className="text-xs tabular-nums text-cp-muted">
                        {plural(a.files, 'file')} · {plural(a.rows, 'transaction')} · {formatRange(a.from, a.to)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {total > 0 ? (
              <ul className="mt-3 space-y-1.5" data-testid="file-list">
                {local.map((f) => (
                  <li key={f.localId} className="text-sm">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-cp-text">{f.name}</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-cp-muted">
                        {f.state === 'working' ? 'Reading…' : f.state === 'columns' ? 'Check the columns' : f.state === 'password' ? 'Password needed' : null}
                        <button type="button" className="underline underline-offset-2 hover:text-cp-text" onClick={() => patchLocal(f.localId, null)}>
                          Remove
                        </button>
                      </span>
                    </div>
                    {f.state === 'error' ? (
                      <p role="alert" className="text-xs text-cp-loss">
                        {f.message}
                      </p>
                    ) : null}
                    {f.state === 'columns' && f.columns ? (
                      <ColumnsPanel fileName={f.name} pending={f.columns} onConfirm={(m, bank) => confirmColumns(f, m, bank)} />
                    ) : null}
                    {f.state === 'password' ? <PasswordRow file={f} onOpen={(pw) => openWithPassword(f, pw)} /> : null}
                  </li>
                ))}
                {shownFiles.map((f) => (
                  <li key={f.id} className="text-sm">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-cp-text">{f.fileName}</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-cp-muted">
                        {f.status === 'read' ? plural(f.rows, 'transaction') : f.status === 'error' ? null : f.pausedUntil ? 'Waiting' : 'Reading…'}
                        <button type="button" className="underline underline-offset-2 hover:text-cp-text" onClick={() => void removeServerFile(f.id)}>
                          Remove
                        </button>
                      </span>
                    </div>
                    {f.status === 'error' ? (
                      <p role="alert" className="text-xs text-cp-loss">
                        {fileErrorText(f.errorCode)}
                      </p>
                    ) : null}
                    {f.pausedUntil ? (
                      <p className="text-xs text-cp-text">
                        The limit for reading PDFs has been reached. This file is kept and is read after {formatWhen(f.pausedUntil)}, when you
                        open this import again. Remove it to import the rest now.
                      </p>
                    ) : null}
                  </li>
                ))}
                {serverFiles.length > shownFiles.length ? (
                  <li>
                    <button type="button" className="text-xs text-cp-accent underline underline-offset-2" onClick={() => setShowAllFiles(true)}>
                      Show all {serverFiles.length} files
                    </button>
                  </li>
                ) : null}
              </ul>
            ) : null}

            <p className="mt-4 text-xs text-cp-muted">
              A CSV is read in your browser. A PDF is read by an AI model on CapitalPulse's server and deleted once it has been
              read. Only the last 4 digits of an account number are kept. Nothing is saved until you choose Import on the next
              step.
            </p>
            {error || failed ? (
              <p role="alert" className="mt-2 text-sm text-cp-loss">
                {error ?? "Something went wrong while checking the import. Try again."}
              </p>
            ) : null}
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={close}>
                Cancel
              </Button>
              <Button type="button" size="sm" disabled={!canReview} loading={busy} onClick={() => void goReview()}>
                Review
              </Button>
            </div>
          </div>
        ) : null}

        {step === 'review' && imp ? (
          <ImportReview
            imp={imp}
            kinds={kinds}
            busy={busy}
            error={error ?? (failed ? "Something went wrong. Try again." : null)}
            onAnswer={(a, change) => void answer(a, change)}
            onBack={() => setStep('files')}
            onRetry={() => void goReview()}
            onImport={() => void doImport()}
          />
        ) : null}

        {step === 'done' && imp ? (
          <ImportDone
            imp={imp}
            kinds={kinds}
            busy={busy}
            error={error ?? (failed ? "The import didn't finish. Nothing was saved. Go back and try again." : null)}
            onUndo={() => void undo()}
            onBack={() => setStep('review')}
            onAnother={startOver}
            onClose={close}
          />
        ) : null}
      </div>
    </Modal>
  );
}

function PasswordRow({ file, onOpen }: { file: LocalFile; onOpen: (password: string) => void }) {
  const [password, setPassword] = useState('');
  return (
    <form
      className="mt-2 rounded-cp border border-cp-border bg-cp-canvas p-3"
      data-testid="password-row"
      onSubmit={(e) => {
        e.preventDefault();
        onOpen(password);
      }}
    >
      <label className="flex flex-col gap-1 text-xs text-cp-muted">
        This PDF is locked. Enter its password to open it.
        <span className="flex gap-2">
          <input
            type="password"
            autoComplete="off"
            className={`${field} min-w-0 flex-1`}
            value={password}
            aria-label={`Password for ${file.name}`}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" size="sm" variant="secondary" disabled={!password}>
            Open
          </Button>
        </span>
      </label>
      {file.message ? (
        <p role="alert" className="mt-1 text-xs text-cp-loss">
          {file.message}
        </p>
      ) : null}
      <p className="mt-1 text-xs text-cp-muted">The password is used once to open this file and is not kept.</p>
    </form>
  );
}
