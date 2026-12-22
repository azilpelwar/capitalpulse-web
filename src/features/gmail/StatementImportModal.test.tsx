import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ApiError } from '@/lib/api/errors';

const listSpendingAccounts = vi.fn();
const importStatement = vi.fn();
const uploadStatementPdf = vi.fn();
const getStatementPdfJob = vi.fn();
const listCsvMappings = vi.fn();
const saveCsvMapping = vi.fn();
const suggestCsvMapping = vi.fn();

vi.mock('@/services/institutions', async () => {
  const { TEST_INSTITUTIONS } = await import('@/features/connections/testCatalog');
  return { institutionsService: { getInstitutions: vi.fn(async () => TEST_INSTITUTIONS) } };
});
vi.mock('@/services/gmail', () => ({
  gmailService: {
    listSpendingAccounts: (...a: unknown[]) => listSpendingAccounts(...a),
    importStatement: (...a: unknown[]) => importStatement(...a),
    uploadStatementPdf: (...a: unknown[]) => uploadStatementPdf(...a),
    getStatementPdfJob: (...a: unknown[]) => getStatementPdfJob(...a),
    listCsvMappings: (...a: unknown[]) => listCsvMappings(...a),
    saveCsvMapping: (...a: unknown[]) => saveCsvMapping(...a),
    suggestCsvMapping: (...a: unknown[]) => suggestCsvMapping(...a),
  },
}));

import { StatementImportModal } from './StatementImportModal';

function file(name: string, text: string, type: string): File {
  return new File([text], name, { type });
}

describe('StatementImportModal', () => {
  beforeEach(() => {
    listCsvMappings.mockResolvedValue([]);
    saveCsvMapping.mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('reads a CSV in the browser, previews it, and imports into a new account', async () => {
    listSpendingAccounts.mockResolvedValue([]);
    importStatement.mockResolvedValue({ imported: 2, skipped: 0, duplicatesFlagged: 1, accountId: 'ba_1' });
    const onImported = vi.fn();
    render(<StatementImportModal open onClose={vi.fn()} onImported={onImported} initialBank="other" />);

    const csv = 'Date,Description,Amount\n2026-12-01,EXAMPLE GROCER,-45.10\n2026-12-02,REFUND SHOP,5.00\n';
    fireEvent.change(screen.getByTestId('csv-input'), { target: { files: [file('s.csv', csv, 'text/csv')] } });

    expect(await screen.findByTestId('preview-summary')).toHaveTextContent('2 transaction(s): 1 money out, 1 money in.');
    expect(screen.getByTestId('csv-mapping')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('RBC'), { target: { value: 'RBC' } });
    fireEvent.click(screen.getByRole('button', { name: /Import 2 transaction/ }));

    await waitFor(() =>
      expect(importStatement).toHaveBeenCalledWith(
        { bankName: 'RBC', accountType: 'credit_card', last4: null, currency: 'CAD' },
        [
          { date: '2026-12-01', description: 'EXAMPLE GROCER', amount: 45.1, direction: 'debit' },
          { date: '2026-12-02', description: 'REFUND SHOP', amount: 5, direction: 'credit' },
        ],
      ),
    );
    expect(await screen.findByText(/Imported 2 transaction/)).toHaveTextContent('1 matched rows from Plaid or Gmail');
    expect(onImported).toHaveBeenCalled();
  });

  it('flipping the sign convention flips debit and credit', async () => {
    listSpendingAccounts.mockResolvedValue([]);
    render(<StatementImportModal open onClose={vi.fn()} onImported={vi.fn()} initialBank="other" />);
    const csv = 'Date,Description,Amount\n2026-12-01,A,-1\n2026-12-02,B,-2\n2026-12-03,C,3\n';
    fireEvent.change(screen.getByTestId('csv-input'), { target: { files: [file('s.csv', csv, 'text/csv')] } });
    expect(await screen.findByTestId('preview-summary')).toHaveTextContent('2 money out, 1 money in');
    fireEvent.change(screen.getByDisplayValue('Negative (-12.50)'), { target: { value: 'pos' } });
    expect(screen.getByTestId('preview-summary')).toHaveTextContent('1 money out, 2 money in');
  });

  it('uploads a PDF, waits for the read, and picks the matching account', async () => {
    listSpendingAccounts.mockResolvedValue([
      { id: 'ba_other', institution: 'MBNA', name: null, accountType: 'credit_card', last4: '1111', currency: 'CAD', source: 'plaid' },
      { id: 'ba_rbc', institution: 'RBC', name: 'RBC Visa', accountType: 'credit_card', last4: '1234', currency: 'CAD', source: 'gmail' },
    ]);
    uploadStatementPdf.mockResolvedValue('job-1');
    getStatementPdfJob.mockResolvedValue({
      status: 'done',
      error: null,
      statement: {
        bankName: 'RBC',
        accountType: 'credit_card',
        last4: '1234',
        currency: 'CAD',
        rows: [{ date: '2026-11-03', description: 'EXAMPLE', amount: 9.99, direction: 'debit' }],
      },
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<StatementImportModal open onClose={vi.fn()} onImported={vi.fn()} initialBank="other" />);
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.change(screen.getByTestId('pdf-input'), {
      target: { files: [file('s.pdf', '%PDF-1.7 synthetic', 'application/pdf')] },
    });
    await waitFor(() => expect(uploadStatementPdf).toHaveBeenCalled());
    expect(uploadStatementPdf.mock.calls[0]?.[0]).toBe('s.pdf');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });
    expect(await screen.findByTestId('preview-summary')).toHaveTextContent('1 transaction(s)');
    expect(screen.getByTestId('account-select')).toHaveValue('ba_rbc');
  });

  it('shows our message for a password-protected PDF', async () => {
    listSpendingAccounts.mockResolvedValue([]);
    uploadStatementPdf.mockRejectedValue(
      new ApiError('x', { status: 422, body: { error: { code: 'PDF_PASSWORD', message: 'This PDF is password-protected.' } } }),
    );
    render(<StatementImportModal open onClose={vi.fn()} onImported={vi.fn()} initialBank="other" />);
    fireEvent.change(screen.getByTestId('pdf-input'), {
      target: { files: [file('s.pdf', '%PDF-1.7', 'application/pdf')] },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('This PDF is password-protected.');
  });

  it('asks which bank (list from the API), then shows where to download that bank\'s CSV', async () => {
    listSpendingAccounts.mockResolvedValue([]);
    render(<StatementImportModal open onClose={vi.fn()} onImported={vi.fn()} />);
    expect(screen.getByTestId('bank-chooser')).toBeInTheDocument();
    expect(screen.queryByTestId('csv-input')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'PC Financial' }));
    expect(screen.getByTestId('download-steps')).toHaveTextContent('Select Export CSV');
    expect(screen.getByTestId('download-steps')).toHaveTextContent('Older history: upload PDF statements.');
    fireEvent.click(screen.getByRole('button', { name: 'Change bank' }));
    expect(screen.getByTestId('bank-chooser')).toBeInTheDocument();
  });

  it('reads an RBC download with fixed rules, splits accounts, and keeps only last 4', async () => {
    listSpendingAccounts.mockResolvedValue([
      { id: 'ba_visa', institution: 'RBC', name: null, accountType: 'credit_card', last4: '9876', currency: 'CAD', source: 'gmail' },
    ]);
    importStatement.mockResolvedValue({ imported: 1, skipped: 0, duplicatesFlagged: 0, accountId: 'x' });
    render(<StatementImportModal open onClose={vi.fn()} onImported={vi.fn()} initialBank="rbc" />);
    await waitFor(() => expect(listSpendingAccounts).toHaveBeenCalled());
    const csv = [
      'Account Type,"Account Number","Transaction Date","Cheque Number","Description 1","Description 2","CAD$","USD$"',
      'Chequing,00000-0001234,8/3/2026,,"EXAMPLE GROCER",,-50.00,,',
      'Visa,4500000000009876,9/3/2026,,"EXAMPLE SOFTWARE","5.00 USD @ 1.400000000000",-7.00,,',
    ].join('\n');
    fireEvent.change(screen.getByTestId('csv-input'), { target: { files: [file('rbc.csv', csv, 'text/csv')] } });
    expect(await screen.findByTestId('preview-summary')).toHaveTextContent('2 transaction(s) in 2 account(s)');
    expect(screen.queryByTestId('csv-mapping')).not.toBeInTheDocument();
    expect(screen.getByTestId('group-account-0')).toHaveValue('new');
    expect(screen.getByTestId('group-account-1')).toHaveValue('ba_visa');
    fireEvent.click(screen.getByRole('button', { name: /Import 2 transaction/ }));
    await waitFor(() => expect(importStatement).toHaveBeenCalledTimes(2));
    expect(importStatement).toHaveBeenNthCalledWith(
      1,
      { bankName: 'RBC', accountType: 'checking', last4: '1234', currency: 'CAD' },
      [{ date: '2026-08-03', description: 'EXAMPLE GROCER', amount: 50, direction: 'debit' }],
    );
    expect(importStatement).toHaveBeenNthCalledWith(2, { accountId: 'ba_visa' }, [
      { date: '2026-09-03', description: 'EXAMPLE SOFTWARE', amount: 7, direction: 'debit' },
    ]);
    expect(JSON.stringify(importStatement.mock.calls)).not.toContain('4500000000009876');
  });

  it('reuses a saved mapping for a known format and saves the confirmed one after import', async () => {
    listSpendingAccounts.mockResolvedValue([]);
    const { formatKey } = await import('./bankProfiles');
    listCsvMappings.mockResolvedValue([
      {
        formatKey: formatKey(['When', 'What', 'Out', 'In']),
        bankName: 'Example Bank',
        mapping: { date: 0, description: 1, amount: null, debit: 2, credit: 3, negativeIsSpend: false, dateOrder: 'DMY' },
      },
    ]);
    importStatement.mockResolvedValue({ imported: 1, skipped: 0, duplicatesFlagged: 0, accountId: 'x' });
    render(<StatementImportModal open onClose={vi.fn()} onImported={vi.fn()} initialBank="other" />);
    await waitFor(() => expect(listCsvMappings).toHaveBeenCalled());
    fireEvent.change(screen.getByTestId('csv-input'), {
      target: { files: [file('x.csv', 'When,What,Out,In\n03/08/2026,EXAMPLE,12.00,\n', 'text/csv')] },
    });
    expect(await screen.findByTestId('mapping-note')).toHaveTextContent('Example Bank');
    expect(screen.getByTestId('preview-summary')).toHaveTextContent('1 money out');
    fireEvent.change(screen.getByPlaceholderText('RBC'), { target: { value: 'Example Bank' } });
    fireEvent.click(screen.getByRole('button', { name: /Import 1 transaction/ }));
    await waitFor(() => expect(saveCsvMapping).toHaveBeenCalled());
    expect(importStatement.mock.calls[0]?.[1]).toEqual([{ date: '2026-08-03', description: 'EXAMPLE', amount: 12, direction: 'debit' }]);
  });

  it('Suggest columns sends header names and shapes, never values', async () => {
    listSpendingAccounts.mockResolvedValue([]);
    suggestCsvMapping.mockResolvedValue({ date: 1, description: 0, amount: 2, debit: null, credit: null, negativeIsSpend: true, dateOrder: 'YMD' });
    render(<StatementImportModal open onClose={vi.fn()} onImported={vi.fn()} initialBank="other" />);
    fireEvent.change(screen.getByTestId('csv-input'), {
      target: { files: [file('x.csv', 'Narrative,Posted,Value\nEXAMPLE SHOP,2026-12-01,-45.10\n', 'text/csv')] },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Suggest columns' }));
    await waitFor(() => expect(suggestCsvMapping).toHaveBeenCalled());
    expect(suggestCsvMapping).toHaveBeenCalledWith(['Narrative', 'Posted', 'Value'], ['text', 'date-iso', 'money-negative']);
    expect(JSON.stringify(suggestCsvMapping.mock.calls)).not.toMatch(/EXAMPLE|45\.10|2026/);
    expect(await screen.findByTestId('mapping-note')).toHaveTextContent('Columns suggested');
  });

  const pdfDone = (over: Record<string, unknown>) =>
    getStatementPdfJob.mockResolvedValue({
      status: 'done',
      error: null,
      statement: {
        bankName: 'Example Bank',
        accountType: 'credit_card',
        last4: '5555',
        currency: 'CAD',
        rows: [{ date: '2026-11-03', description: 'EXAMPLE', amount: 9.99, direction: 'debit' }],
        ...over,
      },
    });

  it('warns when a PDF does not add up, and never defaults to an unrelated account', async () => {
    listSpendingAccounts.mockResolvedValue([
      { id: 'ba_other', institution: 'MBNA', name: null, accountType: 'credit_card', last4: '1111', currency: 'CAD', source: 'plaid' },
    ]);
    uploadStatementPdf.mockResolvedValue('job-1');
    pdfDone({ check: { status: 'mismatch', difference: 12 } });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<StatementImportModal open onClose={vi.fn()} onImported={vi.fn()} initialBank="other" />);
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.change(screen.getByTestId('pdf-input'), { target: { files: [file('s.pdf', '%PDF-1.7', 'application/pdf')] } });
    await waitFor(() => expect(uploadStatementPdf).toHaveBeenCalled());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('off by C$12.00');
    expect(screen.getByTestId('account-select')).toHaveValue('new');
    expect(screen.getByPlaceholderText('RBC')).toHaveValue('Example Bank');
  });

  it('asks for the last 4 a card file leaves out, then shows how the accounts match up', async () => {
    listSpendingAccounts.mockResolvedValueOnce([]).mockResolvedValue([
      {
        id: 'ba_1', institution: 'MBNA', name: null, accountType: 'credit_card', last4: '4321', currency: 'CAD', source: 'statement',
        statement: {
          from: '2026-01-02', to: '2026-04-20', refunds: { count: 2, amount: 45.5 }, paired: 3,
          unpaired: { count: 1, amount: 700 }, emptyMonths: ['2026-03'],
        },
      },
    ]);
    importStatement.mockResolvedValue({ imported: 1, skipped: 0, duplicatesFlagged: 0, accountId: 'ba_1' });
    render(<StatementImportModal open onClose={vi.fn()} onImported={vi.fn()} initialBank="mbna" />);
    const csv = 'Posted Date,Payee,Address,Amount\n01/02/2026,EXAMPLE SHOP,,-10.00\n';
    fireEvent.change(screen.getByTestId('csv-input'), { target: { files: [file('January2026_4321.csv', csv, 'text/csv')] } });
    expect(await screen.findByTestId('group-last4-0')).toHaveValue('4321');
    fireEvent.change(screen.getByTestId('group-last4-0'), { target: { value: '43' } });
    fireEvent.click(screen.getByRole('button', { name: /Import 1 transaction/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('all 4');
    fireEvent.change(screen.getByTestId('group-last4-0'), { target: { value: '4321' } });
    fireEvent.click(screen.getByRole('button', { name: /Import 1 transaction/ }));
    const review = await screen.findByTestId('statement-review');
    expect(importStatement.mock.calls[0]?.[0]).toMatchObject({ bankName: 'MBNA', last4: '4321' });
    expect(review).toHaveTextContent('2 refund(s), C$45.50. 3 card payment(s) or transfer(s) matched.');
    expect(review).toHaveTextContent('1 transfer(s) out, C$700.00, are not counted.');
    expect(review).toHaveTextContent('No transactions in Mar 2026.');
  });

  it('finds the matching card when the file is picked before the accounts have loaded', async () => {
    let send: (list: unknown[]) => void = () => undefined;
    listSpendingAccounts.mockReturnValue(new Promise((resolve) => { send = resolve; }));
    importStatement.mockResolvedValue({ imported: 1, skipped: 0, duplicatesFlagged: 0, accountId: 'ba_9' });
    render(<StatementImportModal open onClose={vi.fn()} onImported={vi.fn()} initialBank="other" />);
    const csv = 'Date,Description,Amount\n2026-06-01,SAMPLE CAFE,5.25\n';
    fireEvent.change(screen.getByTestId('csv-input'), { target: { files: [file('card-4410.csv', csv, 'text/csv')] } });
    send([{ id: 'ba_9', institution: 'Example Bank', name: null, accountType: 'credit_card', last4: '4410', currency: 'CAD', source: 'statement' }]);
    fireEvent.click(await screen.findByRole('button', { name: /Import 1 transaction/ }));
    await waitFor(() => expect(importStatement).toHaveBeenCalled());
    expect(importStatement.mock.calls[0]?.[0]).toEqual({ accountId: 'ba_9' });
  });
});
