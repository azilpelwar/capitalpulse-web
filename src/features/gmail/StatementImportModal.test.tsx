import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ApiError } from '@/lib/api/errors';

const listSpendingAccounts = vi.fn();
const importStatement = vi.fn();
const uploadStatementPdf = vi.fn();
const getStatementPdfJob = vi.fn();

vi.mock('@/services/gmail', () => ({
  gmailService: {
    listSpendingAccounts: (...a: unknown[]) => listSpendingAccounts(...a),
    importStatement: (...a: unknown[]) => importStatement(...a),
    uploadStatementPdf: (...a: unknown[]) => uploadStatementPdf(...a),
    getStatementPdfJob: (...a: unknown[]) => getStatementPdfJob(...a),
  },
}));

import { StatementImportModal } from './StatementImportModal';

function file(name: string, text: string, type: string): File {
  return new File([text], name, { type });
}

describe('StatementImportModal', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('reads a CSV in the browser, previews it, and imports into a new account', async () => {
    listSpendingAccounts.mockResolvedValue([]);
    importStatement.mockResolvedValue({ imported: 2, skipped: 0, duplicatesFlagged: 1, accountId: 'ba_1' });
    const onImported = vi.fn();
    render(<StatementImportModal open onClose={vi.fn()} onImported={onImported} />);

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
    render(<StatementImportModal open onClose={vi.fn()} onImported={vi.fn()} />);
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
    render(<StatementImportModal open onClose={vi.fn()} onImported={vi.fn()} />);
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
    render(<StatementImportModal open onClose={vi.fn()} onImported={vi.fn()} />);
    fireEvent.change(screen.getByTestId('pdf-input'), {
      target: { files: [file('s.pdf', '%PDF-1.7', 'application/pdf')] },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('This PDF is password-protected.');
  });
});
