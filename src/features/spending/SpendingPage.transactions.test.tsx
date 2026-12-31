import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { makePeriod } from '@/features/spending/periodTestFixtures';
import { makeSummary } from '@/features/spending/testFixtures';
import { makeTransaction, makeTransactions } from '@/features/spending/transactionTestFixtures';

vi.mock('lightweight-charts', async () => (await import('@/test/lightweightChartsMock')).lightweightChartsModule());

const spending = vi.hoisted(() => ({
  getSpendingSummary: vi.fn(),
  setMerchantCategory: vi.fn(),
  createCategory: vi.fn(),
  setPayeeTreatment: vi.fn(),
  listLeftOut: vi.fn(),
  listMatches: vi.fn(),
  decideMatch: vi.fn(),
}));
vi.mock('@/services/spending', () => ({ spendingService: spending }));

const periods = vi.hoisted(() => ({
  getSpendingPeriod: vi.fn(),
  getRecurring: vi.fn(),
  getSpendingMonthly: vi.fn(),
}));
vi.mock('@/services/spendingPeriod', () => ({
  isEndpointMissing: (error: unknown) => (error as { status?: number } | null)?.status === 404,
  spendingPeriodService: periods,
}));

const list = vi.hoisted(() => ({ listTransactions: vi.fn(), getAttention: vi.fn(), setCountsAs: vi.fn() }));
vi.mock('@/services/spendingTransactions', () => ({ spendingTransactionsService: list }));

import SpendingPage from '@/features/spending/SpendingPage';
import { ApiError } from '@/lib/api/errors';

const notFound = () => Object.assign(new Error('Not found'), { status: 404 });
const renderPage = (address = '/spending') =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <SpendingPage />
    </MemoryRouter>,
  );
const lastQuery = () => list.listTransactions.mock.lastCall?.[0] as Record<string, unknown>;
const openDetails = async (name: RegExp) => {
  fireEvent.click(await screen.findByRole('button', { name, pressed: false }));
  return within(await screen.findByTestId('transaction-details'));
};

const question = {
  transactionId: 'q1',
  merchant: 'NEFT transfer',
  description: 'NEFT/000/A',
  direction: 'out' as const,
  reason: 'unknown_transfer',
  count: 1,
  amount: 768,
  currency: 'CAD',
  original: { amount: 48000, currency: 'INR' },
  firstDate: '2026-12-12',
  lastDate: '2026-12-12',
  cardLabel: 'Sample Bank ••3333',
  namesPayee: false,
};

describe('SpendingPage: answers, transactions and accounts', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.localStorage.clear();
    spending.getSpendingSummary.mockResolvedValue(makeSummary());
    spending.listLeftOut.mockResolvedValue({ payees: [], countPeople: true });
    spending.listMatches.mockResolvedValue({ suggested: [], matched: [] });
    periods.getSpendingPeriod.mockResolvedValue(makePeriod());
    periods.getRecurring.mockRejectedValue(notFound());
    periods.getSpendingMonthly.mockRejectedValue(notFound());
    list.listTransactions.mockResolvedValue(makeTransactions());
    list.getAttention.mockResolvedValue({ currency: 'CAD', total: 0, items: [] });
    list.setCountsAs.mockResolvedValue({ appliedTo: 'one' });
  });

  it('shows no question card when nothing needs an answer', async () => {
    renderPage();
    await screen.findByTestId('latest');
    expect(screen.queryByTestId('needs-answer')).not.toBeInTheDocument();
  });

  it('asks what an unknown transfer was, saves the answer and reloads the figures', async () => {
    list.getAttention.mockResolvedValue({ currency: 'CAD', total: 1, items: [question] });
    renderPage();
    const card = await screen.findByTestId('needs-answer');
    expect(card).toHaveTextContent('Needs your answer (1)');
    expect(card).toHaveTextContent('What was the ₹48,000.00 ($768.00) payment on Dec 12?');
    list.getAttention.mockResolvedValue({ currency: 'CAD', total: 0, items: [] });
    fireEvent.click(within(card).getByRole('button', { name: /^Investment/ }));
    await waitFor(() => expect(list.setCountsAs).toHaveBeenCalledWith({ transactionId: 'q1', treatAs: 'investment', applyTo: 'one' }));
    await waitFor(() => expect(screen.queryByTestId('needs-answer')).not.toBeInTheDocument());
    expect(periods.getSpendingPeriod).toHaveBeenCalledTimes(2);
  });

  it('asks about a possible match once, as the match, and says when saving failed', async () => {
    const side = (id: string) => ({ id, date: '2026-12-02', description: `LINE ${id}`, account: 'Example Bank', source: 'statement' });
    const match = { type: 'transfer', amount: 768, currency: 'CAD', a: side('q1'), b: side('b1') };
    spending.listMatches.mockResolvedValue({ suggested: [match], matched: [] });
    spending.decideMatch.mockRejectedValue(new Error('nope'));
    list.getAttention.mockResolvedValue({ currency: 'CAD', total: 1, items: [question] });
    renderPage();
    const card = await screen.findByTestId('needs-answer');
    await waitFor(() => expect(card).toHaveTextContent('Is this a move between your own accounts?'));
    expect(card).toHaveTextContent('Needs your answer (1)');
    fireEvent.click(within(card).getByRole('button', { name: /^Yes/ }));
    expect(await within(card).findByRole('alert')).toHaveTextContent("Couldn't save your answer");
    expect(spending.decideMatch).toHaveBeenCalledWith(match, 'same');
  });

  it('puts an account that needs a reconnect with the questions', async () => {
    spending.getSpendingSummary.mockResolvedValue(
      makeSummary({ sources: [{ source: 'plaid', institution: 'Example Bank', lastSyncAt: null, status: 'login_required' }] }),
    );
    renderPage();
    expect(await screen.findByTestId('needs-answer')).toHaveTextContent('Reconnect Example Bank');
  });

  it('opens the list from a figure and from a category', async () => {
    renderPage();
    fireEvent.click(await screen.findByTestId('income-total'));
    await waitFor(() => expect(lastQuery()).toMatchObject({ type: 'income', from: '2026-12-01', to: '2026-12-14', page: 1, pageSize: 50 }));
    fireEvent.click(screen.getByRole('radio', { name: 'Overview' }));
    fireEvent.click(within(screen.getByTestId('category-row-dining')).getByRole('button'));
    fireEvent.click(within(screen.getByTestId('category-row-dining')).getByRole('button', { name: /^See th/ }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ type: 'all', category: 'dining' }));
    expect(screen.getByTestId('category-detail')).toHaveTextContent('Dining');
  });

  it('searches every date once something is typed', async () => {
    renderPage('/spending?tab=transactions');
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search transactions' }), { target: { value: 'cafe' } });
    await waitFor(() => expect(lastQuery()).toMatchObject({ q: 'cafe' }));
    expect(lastQuery()).not.toHaveProperty('from');
    expect(screen.getByLabelText('Dates')).toHaveValue('all');
  });

  it('reads the range, type, category and merchant from a link, and ignores nonsense', async () => {
    renderPage('/spending?tab=transactions&from=2025-01-01&to=2025-12-31&type=investment&category=dining&merchant=EXAMPLE');
    await waitFor(() => expect(lastQuery()).toMatchObject({ type: 'investment', category: 'dining', merchant: 'EXAMPLE' }));
    expect(periods.getSpendingPeriod.mock.calls[0]?.[0]).toEqual({ preset: 'custom', from: '2025-01-01', to: '2025-12-31' });
  });

  it('ignores a link it cannot read', async () => {
    renderPage('/spending?tab=nowhere&from=yesterday&to=2025-12-31&type=gift');
    await screen.findByTestId('month-total');
    expect(periods.getSpendingPeriod.mock.calls[0]?.[0]).toEqual({ preset: 'this_month' });
  });

  it('says why a transaction counts, and changes it for one or for the whole name', async () => {
    renderPage('/spending?tab=transactions');
    const details = await openDetails(/Example Cafe/);
    expect(details.getByText('EXAMPLE CAFE #0001 SAMPLE CITY')).toBeInTheDocument();
    expect(details.getByRole('button', { name: 'Spending' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(details.getByRole('button', { name: 'My own account' }));
    await waitFor(() => expect(list.setCountsAs).toHaveBeenLastCalledWith({ transactionId: 'tx1', treatAs: 'leave_out', applyTo: 'all' }));
    await waitFor(() => expect(details.getByRole('button', { name: 'Investment' })).toBeEnabled());
    fireEvent.click(details.getByRole('radio', { name: 'Just this one' }));
    fireEvent.click(details.getByRole('button', { name: 'Investment' }));
    await waitFor(() => expect(list.setCountsAs).toHaveBeenLastCalledWith({ transactionId: 'tx1', treatAs: 'investment', applyTo: 'one' }));
  });

  it('offers to undo a match instead of a choice on a matched transaction', async () => {
    list.listTransactions.mockResolvedValue(
      makeTransactions([
        makeTransaction({ merchant: 'Card payment', countsAs: 'transfer', reason: 'matched', pairedWith: { id: 'half', cardLabel: 'Sample Card ••2222' } }),
      ]),
    );
    renderPage('/spending?tab=transactions');
    const details = await openDetails(/Card payment/);
    expect(details.getByTestId('why-it-counts')).toHaveTextContent('Sample Card ••2222');
    expect(details.queryByRole('button', { name: 'Spending' })).not.toBeInTheDocument();
    fireEvent.click(details.getByRole('button', { name: /don't belong together/ }));
    await waitFor(() => expect(spending.decideMatch).toHaveBeenCalledWith({ a: { id: 'tx1' }, b: { id: 'half' } }, 'separate'));
  });

  it('changes a category, adds a new one, and says when the name is taken', async () => {
    spending.setMerchantCategory.mockResolvedValue({ updated: 1 });
    renderPage('/spending?tab=transactions');
    const details = await openDetails(/Example Cafe/);
    const select = details.getByLabelText('Category for Example Cafe');
    fireEvent.change(select, { target: { value: 'groceries' } });
    await waitFor(() => expect(spending.setMerchantCategory).toHaveBeenCalledWith('Example Cafe', 'groceries'));
    await waitFor(() => expect(select).toBeEnabled());

    spending.createCategory.mockRejectedValueOnce(new ApiError('x', { status: 409 })).mockResolvedValueOnce({ key: 'c_tea', label: 'Tea' });
    fireEvent.change(select, { target: { value: '__new__' } });
    fireEvent.change(details.getByLabelText('New category name'), { target: { value: 'Tea' } });
    fireEvent.click(details.getByRole('button', { name: 'Add and use' }));
    expect(await details.findByRole('alert')).toHaveTextContent('"Tea" already exists.');
    fireEvent.click(details.getByRole('button', { name: 'Add and use' }));
    await waitFor(() => expect(spending.setMerchantCategory).toHaveBeenLastCalledWith('Example Cafe', 'c_tea'));
  });

  it('hides unchecked accounts from the whole page, says so, and remembers it', async () => {
    const page = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /All accounts/ }));
    const accounts = within(screen.getByRole('group', { name: 'Accounts on this page' }));
    fireEvent.click(accounts.getByRole('checkbox', { name: /Sample Card/ }));

    expect(screen.getByTestId('accounts-left-out')).toHaveTextContent('Hidden on this page: Sample Card ••2222');
    expect(screen.getByRole('button', { name: /1 of 2 accounts/ })).toBeInTheDocument();
    await waitFor(() => expect(lastQuery()).toMatchObject({ exclude: ['ba_2'] }));
    expect(periods.getSpendingPeriod.mock.lastCall?.[3]).toEqual(['ba_2']);
    expect(periods.getSpendingMonthly.mock.lastCall?.[3]).toEqual(['ba_2']);
    expect(periods.getRecurring.mock.lastCall?.[2]).toEqual(['ba_2']);
    expect(list.getAttention.mock.lastCall?.[0]).toEqual(['ba_2']);
    // The last one can't be unchecked, and nothing is saved about any transaction.
    expect(accounts.getByRole('checkbox', { name: /Example Bank/ })).toBeDisabled();
    expect(list.setCountsAs).not.toHaveBeenCalled();
    expect(spending.setPayeeTreatment).not.toHaveBeenCalled();

    page.unmount();
    renderPage();
    expect(await screen.findByTestId('accounts-left-out')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show all accounts' }));
    expect(screen.queryByTestId('accounts-left-out')).not.toBeInTheDocument();
    await waitFor(() => expect(lastQuery()).toMatchObject({ exclude: [] }));
  });

  it('says so when the list cannot be loaded, with a retry', async () => {
    list.listTransactions.mockRejectedValueOnce(new Error('502 <html>'));
    renderPage('/spending?tab=transactions');
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load your transactions");
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: /Example Cafe/ })).toBeInTheDocument();
  });

  it('turns counting payments to people off', async () => {
    spending.setPayeeTreatment.mockResolvedValue({ updated: 1 });
    renderPage('/spending?tab=transactions');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Count payments to people as spending' }));
    await waitFor(() => expect(spending.setPayeeTreatment).toHaveBeenCalledWith('*', 'debit', 'leave_out'));
  });
});
