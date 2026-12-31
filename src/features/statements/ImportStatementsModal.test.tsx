import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ApiError } from '@/lib/api/errors';
import type { AccountOutcome, ImportAccount, StatementImport } from './contract';

const svc = {
  listAccountKinds: vi.fn(),
  listImports: vi.fn(),
  createImport: vi.fn(),
  getImport: vi.fn(),
  addCsvFile: vi.fn(),
  addPdfFile: vi.fn(),
  removeFile: vi.fn(),
  answerAccount: vi.fn(),
  startPreview: vi.fn(),
  startApply: vi.fn(),
  undoImport: vi.fn(),
  changeAccountKind: vi.fn(),
};
const listCsvMappings = vi.fn();
const saveCsvMapping = vi.fn();

vi.mock('@/services/institutions', async () => {
  const { TEST_INSTITUTIONS } = await import('@/features/connections/testCatalog');
  return { institutionsService: { getInstitutions: vi.fn(async () => TEST_INSTITUTIONS) } };
});
vi.mock('@/services/statementImports', () => ({
  statementImportService: new Proxy({}, { get: (_t, name: string) => (...a: unknown[]) => (svc as Record<string, (...x: unknown[]) => unknown>)[name]!(...a) }),
}));
vi.mock('@/services/gmail', () => ({
  gmailService: {
    listCsvMappings: (...a: unknown[]) => listCsvMappings(...a),
    saveCsvMapping: (...a: unknown[]) => saveCsvMapping(...a),
    suggestCsvMapping: vi.fn(),
  },
}));

import { ImportStatementsModal } from './ImportStatementsModal';

const KINDS = [
  { kind: 'checking', label: 'Chequing', treatment: 'bank' },
  { kind: 'credit_card', label: 'Credit card', treatment: 'card' },
  { kind: 'line_of_credit', label: 'Line of credit', treatment: 'credit_line' },
  { kind: 'investment', label: 'Investment', treatment: 'investment' },
];

const account = (over: Partial<ImportAccount>): ImportAccount => ({
  key: 'n:1111:CAD', partIds: ['p1'], files: 1, bankName: 'Northwind Bank', last4: '1111', currency: 'CAD', kind: 'credit_card', kindSource: 'file',
  kindSuggestion: null, treatment: 'card', rows: 3, from: '2026-03-02', to: '2026-03-11', gaps: [], balance: { match: 0, mismatch: 0, unknown: 0 },
  targetAccountId: null, skipped: false, needs: [], outcome: 'import', ...over,
});
const outcome = (over: Partial<AccountOutcome> = {}): AccountOutcome => ({
  key: 'n:1111:CAD', accountId: 'ba_1', created: true, rows: 3, added: 3, known: 0, spending: { count: 2, amount: 37 }, refunds: { count: 0, amount: 0 },
  income: { count: 0, amount: 0 }, movedOut: { count: 0, amount: 0 }, movedIn: { count: 1, amount: 300 }, paired: 1, ...over,
});
const imp = (over: Partial<StatementImport>): StatementImport => ({
  id: 'imp-1', status: 'draft', createdAt: '2026-03-12T10:00:00Z', appliedAt: null, undoneAt: null, errorCode: null,
  files: [{ id: 'f1', fileName: 'card.csv', format: 'csv', status: 'read', errorCode: null, accounts: 1, rows: 3 }],
  accounts: [account({})], reading: 0, questions: 0, preview: null, result: null, ...over,
});

const CARD_CSV = 'Posted Date,Payee,Address,Amount\n03/02/2026,SAMPLE CAFE,TORONTO,-12.00\n03/05/2026,DEMO BOOKS,TORONTO,-25.00\n03/11/2026,PAYMENT,,300.00\n';
const file = (name: string, text: string, type = 'text/csv') => new File([text], name, { type });
const drop = (...files: File[]) => fireEvent.change(screen.getByTestId('statement-files'), { target: { files } });
const show = (props: Partial<Parameters<typeof ImportStatementsModal>[0]> = {}) => {
  const onChanged = vi.fn();
  render(
    <MemoryRouter>
      <ImportStatementsModal open onClose={vi.fn()} onChanged={onChanged} {...props} />
    </MemoryRouter>,
  );
  return { onChanged };
};

describe('ImportStatementsModal', () => {
  beforeEach(() => {
    svc.listAccountKinds.mockResolvedValue(KINDS);
    svc.createImport.mockResolvedValue('imp-1');
    svc.addCsvFile.mockResolvedValue('f1');
    svc.addPdfFile.mockResolvedValue('f2');
    svc.startPreview.mockResolvedValue(undefined);
    svc.startApply.mockResolvedValue(undefined);
    svc.answerAccount.mockResolvedValue(undefined);
    svc.undoImport.mockResolvedValue(undefined);
    listCsvMappings.mockResolvedValue([]);
    saveCsvMapping.mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('starts with files, not with a bank question', () => {
    show();
    expect(screen.getByText('Drop statements here, or choose files')).toBeInTheDocument();
    expect(screen.queryByText(/Which bank/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review' })).toBeDisabled();
  });

  it('takes several files at once, shows the accounts found, then the review and the result with an undo', async () => {
    svc.getImport.mockResolvedValue(imp({}));
    const { onChanged } = show();
    drop(file('card.csv', CARD_CSV), file('card-2.csv', CARD_CSV));

    await waitFor(() => expect(svc.addCsvFile).toHaveBeenCalledTimes(2));
    expect(svc.createImport).toHaveBeenCalledTimes(1);
    expect(svc.addCsvFile.mock.calls[0]).toEqual([
      'imp-1',
      'card.csv',
      [expect.objectContaining({ bankName: 'MBNA', kind: 'credit_card', kindStated: true, rows: expect.arrayContaining([expect.objectContaining({ amount: 12 })]) })],
    ]);
    const found = await screen.findByTestId('found-accounts');
    expect(found).toHaveTextContent('Northwind Bank ••1111');
    expect(found).toHaveTextContent('Credit card');

    svc.getImport.mockResolvedValue(imp({ status: 'ready', preview: { accounts: [outcome()], added: 3, known: 0, from: '2026-03-02', to: '2026-03-11' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    const review = await screen.findByTestId('step-review');
    expect(svc.startPreview).toHaveBeenCalledWith('imp-1');
    expect(review).toHaveTextContent('Purchases count as spending. Payments to the card are transfers, not spending.');
    expect(review).toHaveTextContent('New account');
    expect(screen.getByTestId('review-summary')).toHaveTextContent('3 new transactions will be added.');

    svc.getImport.mockResolvedValue(
      imp({ status: 'applied', appliedAt: '2026-03-12T10:05:00Z', result: { accounts: [outcome()], added: 3, known: 0, from: '2026-03-02', to: '2026-03-11' } }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Import 3 transactions' }));
    const done = await screen.findByTestId('step-done');
    expect(svc.startApply).toHaveBeenCalledWith('imp-1');
    expect(done).toHaveTextContent('3 new transactions imported');
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Statements imported: 3 new transactions.'));

    svc.getImport.mockResolvedValue(imp({ status: 'undone' }));
    fireEvent.click(screen.getByRole('button', { name: 'Undo this import' }));
    fireEvent.click(screen.getByRole('button', { name: 'Undo import' }));
    await waitFor(() => expect(svc.undoImport).toHaveBeenCalledWith('imp-1'));
    expect(await screen.findByText(/This import was undone/)).toBeInTheDocument();
  });

  it('asks only what the files did not settle, and offers the likely answer', async () => {
    const held = account({ key: 'n:3333:CAD', last4: '3333', kind: null, kindSource: null, kindSuggestion: 'line_of_credit', treatment: null, needs: ['kind'], outcome: 'held' });
    svc.getImport.mockResolvedValue(imp({ status: 'ready', accounts: [account({}), held], questions: 1, preview: { accounts: [outcome()], added: 3, known: 0, from: null, to: null } }));
    show({ resumeId: 'imp-1' });
    await screen.findByTestId('found-accounts');
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));

    const question = await screen.findByTestId('account-question');
    expect(within(question).getByRole('combobox')).toHaveValue('line_of_credit');
    expect(question).toHaveTextContent('Interest, fees and anything paid straight from it count as spending.');
    expect(screen.getAllByTestId('account-question')).toHaveLength(1);
    expect(screen.getByTestId('review-summary')).toHaveTextContent('1 account with an open question will be left out.');

    fireEvent.click(within(question).getByRole('button', { name: 'Save answer' }));
    await waitFor(() => expect(svc.answerAccount).toHaveBeenCalledWith('imp-1', ['p1'], { kind: 'line_of_credit' }));
    expect(svc.startPreview).toHaveBeenCalledTimes(2);
  });

  it('lets the kind be changed on the review screen', async () => {
    svc.getImport.mockResolvedValue(imp({ status: 'ready', preview: { accounts: [outcome()], added: 3, known: 0, from: null, to: null } }));
    show({ resumeId: 'imp-1' });
    await screen.findByTestId('found-accounts');
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    fireEvent.change(await screen.findByLabelText('Kind of account for Northwind Bank ••1111'), { target: { value: 'line_of_credit' } });
    await waitFor(() => expect(svc.answerAccount).toHaveBeenCalledWith('imp-1', ['p1'], { kind: 'line_of_credit' }));
  });

  it('names each file that does not add up, and by how much', async () => {
    const card = account({
      balance: { match: 1, mismatch: 2, unknown: 0 },
      unbalanced: [
        { fileName: 'march.pdf', from: '2026-03-01', to: '2026-03-31', difference: -12.5 },
        { fileName: 'april.pdf', from: '2026-04-01', to: '2026-04-30', difference: null },
      ],
    });
    svc.getImport.mockResolvedValue(imp({ status: 'ready', accounts: [card], preview: { accounts: [outcome()], added: 3, known: 0, from: null, to: null } }));
    show({ resumeId: 'imp-1' });
    await screen.findByTestId('found-accounts');
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    const review = await screen.findByTestId('step-review');
    expect(review).toHaveTextContent('2 files did not add up');
    expect(review).toHaveTextContent(/march\.pdf \(.*\): off by .*12\.50/);
    expect(review).toHaveTextContent(/april\.pdf \(.*\): does not add up/);
  });

  it('says plainly that an investment statement adds nothing', async () => {
    const tfsa = account({ key: 'n:7777:CAD', last4: '7777', kind: 'investment', treatment: 'investment', outcome: 'investment' });
    svc.getImport.mockResolvedValue(imp({ status: 'ready', accounts: [tfsa], preview: null }));
    show({ resumeId: 'imp-1' });
    await screen.findByTestId('found-accounts');
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    expect(await screen.findByTestId('step-review')).toHaveTextContent('Not spending or income, so nothing is added.');
    expect(screen.getByRole('button', { name: 'Import' })).toBeDisabled();
  });

  it('asks for the password of a locked PDF and sends it once', async () => {
    svc.addPdfFile
      .mockRejectedValueOnce(new ApiError('locked', { status: 422, body: { error: { code: 'PDF_PASSWORD', message: 'This PDF is password-protected.' } } }))
      .mockRejectedValueOnce(new ApiError('wrong', { status: 422, body: { error: { code: 'PDF_PASSWORD_WRONG', message: 'That password did not open the PDF.' } } }))
      .mockResolvedValueOnce('f2');
    svc.getImport.mockResolvedValue(imp({ files: [{ id: 'f2', fileName: 'locked.pdf', format: 'pdf', status: 'reading', errorCode: null, accounts: 0, rows: 0 }], accounts: [], reading: 1 }));
    show();
    drop(file('locked.pdf', '%PDF-1.7 invented', 'application/pdf'));

    const row = await screen.findByTestId('password-row');
    fireEvent.change(within(row).getByLabelText('Password for locked.pdf'), { target: { value: 'guess' } });
    fireEvent.click(within(row).getByRole('button', { name: 'Open' }));
    expect(await screen.findByText("That password didn't open the file.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Password for locked.pdf'), { target: { value: 'open sesame' } });
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    await waitFor(() => expect(svc.addPdfFile).toHaveBeenLastCalledWith('imp-1', 'locked.pdf', btoa('%PDF-1.7 invented'), 'open sesame'));
    await waitFor(() => expect(screen.queryByTestId('password-row')).not.toBeInTheDocument());
    expect(screen.getByTestId('files-progress')).toHaveTextContent('Reading 1 file of 1.');
  });

  it('has the columns of an unknown layout confirmed, and one bad file does not stop the rest', async () => {
    svc.getImport.mockResolvedValue(imp({}));
    show();
    drop(file('notes.xlsx', 'x', 'application/vnd.ms-excel'), file('bank.csv', 'Txn Date,Narration,Amount\n2026-03-02,EXAMPLE GROCER,-40.00\n'), file('card.csv', CARD_CSV));

    expect(await screen.findByText('Only CSV and PDF files can be read. Export this one as CSV or PDF.')).toBeInTheDocument();
    await waitFor(() => expect(svc.addCsvFile).toHaveBeenCalledTimes(1));
    const panel = await screen.findByTestId('columns-panel');
    expect(screen.getByTestId('columns-summary')).toHaveTextContent('1 transaction: 1 money out, 0 money in.');
    fireEvent.click(within(panel).getByRole('button', { name: 'Use these columns' }));
    await waitFor(() => expect(svc.addCsvFile).toHaveBeenCalledTimes(2));
    expect(svc.addCsvFile.mock.calls[1]![2]).toEqual([expect.objectContaining({ bankName: null, kind: null, kindStated: false, rows: [expect.objectContaining({ amount: 40 })] })]);
    expect(saveCsvMapping).toHaveBeenCalled();
  });

  it('settles every waiting file of a layout with one answer, bank included', async () => {
    svc.getImport.mockResolvedValue(imp({}));
    show();
    const csv = (day: string) => `Txn Date,Narration,Amount\n2026-03-${day},EXAMPLE GROCER,-40.00\n`;
    drop(file('march-a.csv', csv('02')), file('march-b.csv', csv('09')));
    await waitFor(() => expect(screen.getAllByTestId('columns-panel')).toHaveLength(2));
    const panel = screen.getAllByTestId('columns-panel')[0]!;
    fireEvent.change(within(panel).getByLabelText('Bank or card'), { target: { value: 'Fabrikam' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Use these columns' }));
    await waitFor(() => expect(svc.addCsvFile).toHaveBeenCalledTimes(2));
    for (const call of svc.addCsvFile.mock.calls) expect(call[2]).toEqual([expect.objectContaining({ bankName: 'Fabrikam' })]);
    expect(saveCsvMapping).toHaveBeenCalledWith(expect.any(String), 'Fabrikam', expect.anything());
  });

  it('does not go on with dates that read both ways until the format is chosen', async () => {
    svc.getImport.mockResolvedValue(imp({}));
    show();
    drop(file('bank.csv', 'Txn Date,Narration,Amount\n03/04/2026,EXAMPLE GROCER,-40.00\n'));
    const panel = await screen.findByTestId('columns-panel');
    expect(within(panel).getByTestId('date-question')).toBeInTheDocument();
    const go = within(panel).getByRole('button', { name: 'Use these columns' });
    expect(go).toBeDisabled();
    fireEvent.change(within(panel).getByLabelText('Date format'), { target: { value: 'DMY' } });
    fireEvent.click(go);
    await waitFor(() => expect(svc.addCsvFile).toHaveBeenCalledTimes(1));
    expect(svc.addCsvFile.mock.calls[0]![2][0].rows[0].date).toBe('2026-04-03');
  });

  it('lets the bank and currency be corrected on the review screen', async () => {
    svc.getImport.mockResolvedValue(imp({ status: 'ready', accounts: [account({ targetAccountId: 'ba_9' })], preview: { accounts: [outcome()], added: 3, known: 0, from: null, to: null } }));
    show({ resumeId: 'imp-1' });
    await screen.findByTestId('found-accounts');
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Change bank or currency' }));
    const form = screen.getByTestId('account-details');
    fireEvent.change(within(form).getByLabelText('Bank or card'), { target: { value: 'Fabrikam' } });
    fireEvent.change(within(form).getByLabelText('Currency (3 letters)'), { target: { value: 'usd' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(svc.answerAccount).toHaveBeenCalledWith('imp-1', ['p1'], { bankName: 'Fabrikam', currency: 'USD', targetAccountId: null }));
  });

  it('says when a file waits for the reading limit, and that it is kept', async () => {
    svc.getImport.mockResolvedValue(
      imp({
        files: [imp({}).files[0]!, { id: 'f8', fileName: 'chequing.pdf', format: 'pdf', status: 'queued', errorCode: null, pausedUntil: '2026-03-13T15:00:00Z', accounts: 0, rows: 0 }],
        paused: 1,
      }),
    );
    show({ resumeId: 'imp-1' });
    expect(await screen.findByText(/The limit for reading PDFs has been reached\. This file is kept/)).toBeInTheDocument();
    expect(screen.getByTestId('files-progress')).toHaveTextContent('1 file is waiting to be read.');
    expect(screen.getByRole('button', { name: 'Review' })).toBeEnabled();
  });

  it('shows a file the server could not use without blocking the review', async () => {
    svc.getImport.mockResolvedValue(
      imp({ files: [imp({}).files[0]!, { id: 'f9', fileName: 'payslip.pdf', format: 'pdf', status: 'error', errorCode: 'NOT_STATEMENT', accounts: 0, rows: 0 }] }),
    );
    show({ resumeId: 'imp-1' });
    expect(await screen.findByText('Not a bank or card statement. Nothing was imported from it.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review' })).toBeEnabled();
  });
});
