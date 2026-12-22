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

  it('offers Not a transaction on email rows only and removes that one purchase', async () => {
    const { recent } = makeSummary();
    const rows = [
      { ...recent[0]!, id: 'g1', merchant: 'Email Shop', source: 'gmail' as const },
      { ...recent[2]!, id: 'p1', merchant: 'Plaid Shop' },
    ];
    const onNotTransaction = vi.fn().mockResolvedValue(undefined);
    render(<RecentTransactions transactions={rows} currency="CAD" onCategoryChange={vi.fn()} onNotTransaction={onNotTransaction} />);
    const emailSelect = screen.getByLabelText('Category for Email Shop');
    const plaidSelect = screen.getByLabelText('Category for Plaid Shop');
    expect(plaidSelect).not.toHaveTextContent('Not a transaction');
    fireEvent.change(emailSelect, { target: { value: '__not_transaction__' } });
    await waitFor(() => expect(onNotTransaction).toHaveBeenCalledWith('g1'));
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

  it('lists custom categories and uses one', async () => {
    const { recent } = makeSummary();
    const onCategoryChange = vi.fn().mockResolvedValue(undefined);
    render(
      <RecentTransactions
        transactions={recent}
        currency="CAD"
        onCategoryChange={onCategoryChange}
        customCategories={[{ key: 'c_car_parking', label: 'Car & parking' }]}
      />,
    );
    const select = screen.getByLabelText('Category for Sample Cafe');
    expect(select).toHaveTextContent('Car & parking');
    // No create callback, no "New category" option.
    expect(select).not.toHaveTextContent('New category');
    fireEvent.change(select, { target: { value: 'c_car_parking' } });
    await waitFor(() => expect(onCategoryChange).toHaveBeenCalledWith('Sample Cafe', 'c_car_parking'));
  });

  it('adds a new category from the dropdown and applies it to that merchant', async () => {
    const { recent } = makeSummary();
    const onCategoryChange = vi.fn().mockResolvedValue(undefined);
    const onCreateCategory = vi.fn().mockResolvedValue({ key: 'c_car_wash', label: 'Car wash' });
    render(
      <RecentTransactions
        transactions={recent}
        currency="CAD"
        onCategoryChange={onCategoryChange}
        onCreateCategory={onCreateCategory}
      />,
    );
    fireEvent.change(screen.getByLabelText('Category for Sample Cafe'), { target: { value: '__new__' } });
    expect(onCategoryChange).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('New category name'), { target: { value: ' Car wash ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add and use' }));
    await waitFor(() => expect(onCreateCategory).toHaveBeenCalledWith('Car wash'));
    await waitFor(() => expect(onCategoryChange).toHaveBeenCalledWith('Sample Cafe', 'c_car_wash'));
    expect(screen.queryByLabelText('New category name')).not.toBeInTheDocument();
  });

  it('keeps the form open and shows the reason when adding fails', async () => {
    const { recent } = makeSummary();
    const onCategoryChange = vi.fn();
    const onCreateCategory = vi.fn().mockRejectedValue(new Error('"Dining" already exists.'));
    render(
      <RecentTransactions
        transactions={recent}
        currency="CAD"
        onCategoryChange={onCategoryChange}
        onCreateCategory={onCreateCategory}
      />,
    );
    fireEvent.change(screen.getByLabelText('Category for Sample Cafe'), { target: { value: '__new__' } });
    fireEvent.change(screen.getByLabelText('New category name'), { target: { value: 'Dining' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add and use' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('"Dining" already exists.');
    expect(screen.getByLabelText('New category name')).toBeInTheDocument();
    expect(onCategoryChange).not.toHaveBeenCalled();
  });
});
