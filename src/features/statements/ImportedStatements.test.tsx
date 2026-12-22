import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const listImports = vi.fn();
const listAccountKinds = vi.fn();
const undoImport = vi.fn();
const changeAccountKind = vi.fn();
const listSpendingAccounts = vi.fn();

vi.mock('@/services/statementImports', () => ({
  statementImportService: {
    listImports: (...a: unknown[]) => listImports(...a),
    listAccountKinds: (...a: unknown[]) => listAccountKinds(...a),
    undoImport: (...a: unknown[]) => undoImport(...a),
    changeAccountKind: (...a: unknown[]) => changeAccountKind(...a),
  },
}));
vi.mock('@/services/gmail', () => ({ gmailService: { listSpendingAccounts: (...a: unknown[]) => listSpendingAccounts(...a) } }));

import { ImportedStatements } from './ImportedStatements';

const DATA = {
  imports: [
    { id: 'imp-2', status: 'draft', createdAt: '2026-05-21T10:00:00Z', appliedAt: null, files: ['line.csv'], added: 0, known: 0, accounts: 1, questions: 1 },
    { id: 'imp-1', status: 'applied', createdAt: '2026-05-20T10:00:00Z', appliedAt: '2026-05-20T10:05:00Z', files: ['jan.pdf', 'feb.pdf', 'apr.pdf'], added: 120, known: 4, accounts: 1, questions: 0 },
  ],
  coverage: [
    { accountId: 'ba_1', from: '2026-01-20', to: '2026-05-19', periods: [], gaps: [{ from: '2026-03-20', to: '2026-04-19' }], files: 3 },
  ],
};

describe('ImportedStatements', () => {
  beforeEach(() => {
    listImports.mockResolvedValue(DATA);
    listAccountKinds.mockResolvedValue([
      { kind: 'credit_card', label: 'Credit card', treatment: 'card' },
      { kind: 'line_of_credit', label: 'Line of credit', treatment: 'credit_line' },
      { kind: 'investment', label: 'Investment', treatment: 'investment' },
    ]);
    listSpendingAccounts.mockResolvedValue([
      { id: 'ba_1', institution: 'Northwind Bank', name: null, accountType: 'credit_card', last4: '1111', currency: 'CAD', source: 'statement' },
    ]);
    undoImport.mockResolvedValue(undefined);
    changeAccountKind.mockResolvedValue(undefined);
  });
  afterEach(() => vi.clearAllMocks());

  it('shows nothing until something has been imported', async () => {
    listImports.mockResolvedValue({ imports: [], coverage: [] });
    const { container } = render(<ImportedStatements onImport={vi.fn()} onChanged={vi.fn()} />);
    await waitFor(() => expect(listImports).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('shows what each account covers by date, and the period no statement covers', async () => {
    render(<ImportedStatements onImport={vi.fn()} onChanged={vi.fn()} />);
    const row = await screen.findByTestId('coverage-ba_1');
    expect(row).toHaveTextContent('Northwind Bank ••1111');
    expect(row).toHaveTextContent('Jan 20, 2026 to May 19, 2026');
    expect(row).toHaveTextContent('No statement covers Mar 20, 2026 to Apr 19, 2026.');
  });

  it('changes the kind of an account, offering only kinds that hold transactions', async () => {
    const onChanged = vi.fn();
    render(<ImportedStatements onImport={vi.fn()} onChanged={onChanged} />);
    const select = await screen.findByLabelText('Kind of account for Northwind Bank ••1111');
    expect(within(select).queryByRole('option', { name: 'Investment' })).not.toBeInTheDocument();
    fireEvent.change(select, { target: { value: 'line_of_credit' } });
    await waitFor(() => expect(changeAccountKind).toHaveBeenCalledWith('ba_1', 'line_of_credit'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Northwind Bank ••1111 is now counted as line of credit.'));
  });

  it('undoes a whole import after a confirmation, and continues one that was not finished', async () => {
    const onImport = vi.fn();
    const onChanged = vi.fn();
    render(<ImportedStatements onImport={onImport} onChanged={onChanged} />);
    const applied = await screen.findByTestId('import-imp-1');
    expect(applied).toHaveTextContent('jan.pdf, feb.pdf and 1 more');
    expect(applied).toHaveTextContent('120 transactions added, 4 already here');
    fireEvent.click(within(applied).getByRole('button', { name: 'Undo' }));
    expect(undoImport).not.toHaveBeenCalled();
    fireEvent.click(within(applied).getByRole('button', { name: 'Undo import' }));
    await waitFor(() => expect(undoImport).toHaveBeenCalledWith('imp-1'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Import undone. Everything it added has been removed.'));

    fireEvent.click(within(screen.getByTestId('import-imp-2')).getByRole('button', { name: 'Continue' }));
    expect(onImport).toHaveBeenCalledWith('imp-2');
    fireEvent.click(screen.getByRole('button', { name: 'Add statements' }));
    expect(onImport).toHaveBeenLastCalledWith();
  });
});
