import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RecentTransactions } from '@/features/spending/RecentTransactions';
import { makeSummary } from '@/features/spending/testFixtures';

describe('RecentTransactions', () => {
  it('shows pending purchases and refunds', () => {
    const { recent } = makeSummary();
    render(<RecentTransactions transactions={recent} currency="CAD" onCategoryChange={vi.fn()} />);
    expect(screen.getByText('Example Grocer')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText('Refund $20.00')).toBeInTheDocument();
  });

  it('marks rows from alert emails and statements, not Plaid rows', () => {
    const { recent } = makeSummary();
    const rows = [
      { ...recent[0]!, id: 'g', merchant: 'Email Shop', source: 'gmail' as const },
      { ...recent[1]!, id: 's', merchant: 'Statement Shop', source: 'statement' as const },
      { ...recent[2]!, id: 'p', merchant: 'Plaid Shop' },
    ];
    render(<RecentTransactions transactions={rows} currency="CAD" onCategoryChange={vi.fn()} />);
    expect(screen.getByTitle('From a bank alert email')).toHaveTextContent('Email');
    expect(screen.getByTitle('From an imported statement')).toHaveTextContent('Statement');
    expect(screen.queryByTitle('From Plaid')).not.toBeInTheDocument();
  });

  it('changes a merchant category through the callback', async () => {
    const { recent } = makeSummary();
    const onCategoryChange = vi.fn().mockResolvedValue(undefined);
    render(<RecentTransactions transactions={recent} currency="CAD" onCategoryChange={onCategoryChange} />);
    fireEvent.change(screen.getByLabelText('Category for Sample Cafe'), { target: { value: 'groceries' } });
    await waitFor(() => expect(onCategoryChange).toHaveBeenCalledWith('Sample Cafe', 'groceries'));
  });

  it('shows a friendly error when the update fails', async () => {
    const { recent } = makeSummary();
    const onCategoryChange = vi.fn().mockRejectedValue(new Error('500 internal: stack trace'));
    render(<RecentTransactions transactions={recent} currency="CAD" onCategoryChange={onCategoryChange} />);
    fireEvent.change(screen.getByLabelText('Category for Demo Transit'), { target: { value: 'travel' } });
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't update the category for Demo Transit");
    expect(screen.queryByText(/stack trace/)).not.toBeInTheDocument();
  });

  it('has an empty state', () => {
    render(<RecentTransactions transactions={[]} currency="CAD" onCategoryChange={vi.fn()} />);
    expect(screen.getByText(/No recent card purchases/)).toBeInTheDocument();
  });
});
