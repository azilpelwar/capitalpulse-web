import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter, useLocation } from 'react-router-dom';
import { makePeriod } from '@/features/spending/periodTestFixtures';
import { makeEmptySummary, makeSummary } from '@/features/spending/testFixtures';
import { makeTransaction, makeTransactions } from '@/features/spending/transactionTestFixtures';

vi.mock('lightweight-charts', async () => (await import('@/test/lightweightChartsMock')).lightweightChartsModule());

const spending = vi.hoisted(() => ({
  getSpendingSummary: vi.fn(),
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
  setCurrency: vi.fn(),
}));
vi.mock('@/services/spendingPeriod', () => ({
  isEndpointMissing: (error: unknown) => (error as { status?: number } | null)?.status === 404,
  spendingPeriodService: periods,
}));

const list = vi.hoisted(() => ({ listTransactions: vi.fn(), listEvery: vi.fn(), getAttention: vi.fn(), changeMany: vi.fn(), undoMany: vi.fn() }));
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
    list.changeMany.mockResolvedValue({ changed: 1, alsoChanged: 0, skipped: 0, undo: { rows: ['before'] } });
    list.undoMany.mockResolvedValue({ restored: 1 });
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
    await waitFor(() => expect(list.changeMany).toHaveBeenCalledWith({ ids: ['q1'], treatAs: 'investment', applyTo: 'one' }));
    await waitFor(() => expect(screen.queryByTestId('needs-answer')).not.toBeInTheDocument());
    expect(periods.getSpendingPeriod).toHaveBeenCalledTimes(2);
    // An answer can be taken back.
    expect(screen.getByTestId('change-note')).toHaveTextContent('1 transaction changed.');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(list.undoMany).toHaveBeenCalledWith({ rows: ['before'] }));
  });

  it('says so when an answer changed nothing', async () => {
    list.getAttention.mockResolvedValue({ currency: 'CAD', total: 1, items: [question] });
    list.changeMany.mockResolvedValue({ changed: 0, alsoChanged: 0, skipped: 1, undo: { rows: [] } });
    renderPage();
    const card = within(await screen.findByTestId('needs-answer'));
    fireEvent.click(card.getByRole('button', { name: /^Investment/ }));
    expect(await card.findByRole('alert')).toHaveTextContent("Couldn't save your answer");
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
    // One date control for the page: it says so, and a pick there applies to the list again.
    expect(screen.getByTestId('period-title')).toHaveTextContent('All dates');
    fireEvent.click(screen.getByTestId('period-title'));
    fireEvent.click(screen.getByRole('button', { name: 'This month' }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ q: 'cafe', from: '2026-12-01' }));
  });

  it('goes back to the dates on screen when the search is cleared, and keeps them when filters are', async () => {
    renderPage('/spending?tab=transactions&type=income');
    const box = await screen.findByRole('searchbox', { name: 'Search transactions' });
    fireEvent.change(box, { target: { value: 'cafe' } });
    await waitFor(() => expect(lastQuery()).toMatchObject({ q: 'cafe' }));
    fireEvent.change(box, { target: { value: '' } });
    await waitFor(() => expect(lastQuery()).toMatchObject({ from: '2026-12-01', type: 'income' }));
    fireEvent.click(screen.getByTestId('period-title'));
    fireEvent.click(screen.getByRole('button', { name: 'All dates' }));
    expect(screen.queryByTestId('date-range')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ type: 'all' }));
    expect(lastQuery()).not.toHaveProperty('from');
  });

  it('keeps what is on screen in the address, and follows a link to this page', async () => {
    const Address = () => {
      const { search } = useLocation();
      return (
        <>
          <output data-testid="address">{search}</output>
          <Link to="/spending?tab=transactions&category=dining">elsewhere</Link>
        </>
      );
    };
    render(
      <MemoryRouter initialEntries={['/spending?keep=1']}>
        <SpendingPage />
        <Address />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByTestId('income-total'));
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search transactions' }), { target: { value: 'pay' } });
    await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('?keep=1&tab=transactions&dates=search&type=income&q=pay'));
    fireEvent.click(screen.getByRole('link', { name: 'elsewhere' }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ category: 'dining', type: 'all', from: '2026-12-01' }));
    expect(screen.getByRole('searchbox', { name: 'Search transactions' })).toHaveValue('');
  });

  it('closes the details with Escape and goes back to the row', async () => {
    renderPage('/spending?tab=transactions');
    const details = await openDetails(/Example Cafe/);
    expect(details.getByRole('heading', { name: /Example Cafe/i })).toHaveFocus();
    fireEvent.keyDown(details.getByRole('heading', { name: /Example Cafe/i }), { key: 'Escape' });
    expect(screen.queryByTestId('transaction-details')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Example Cafe/ })).toHaveFocus();
  });

  it('asks once what a repeating payment is for, applies it to the whole name, and can undo it', async () => {
    const rent = {
      transactionId: 'r1', merchantKey: 'EXAMPLE PERSON', merchant: 'Example Person', cadence: 'monthly', typicalAmount: 1800, currency: 'CAD',
      count: 6, total: 10800, firstDate: '2026-07-02', lastDate: '2026-12-01', cardLabel: 'Sample Bank ••3333', category: 'people',
    };
    list.getAttention.mockResolvedValue({ currency: 'CAD', total: 0, items: [], repeating: [rent] });
    list.changeMany.mockImplementation(async () => {
      list.getAttention.mockResolvedValue({ currency: 'CAD', total: 0, items: [], repeating: [] });
      return { changed: 1, alsoChanged: 5, skipped: 0, undo: { rows: [] } };
    });
    renderPage();
    const card = within(await screen.findByTestId('needs-answer'));
    expect(card.getByText('What is the $1,800.00 to Example Person?')).toBeInTheDocument();
    expect(card.getByRole('button', { name: /^Leave in Payments to people/ })).toBeInTheDocument();
    fireEvent.click(card.getByRole('button', { name: /^Rent & mortgage/ }));
    await waitFor(() => expect(list.changeMany).toHaveBeenCalledWith({ ids: ['r1'], category: 'housing', applyTo: 'all' }));
    expect(await screen.findByTestId('change-note')).toHaveTextContent('Rent & mortgage: 6 transactions changed.');
    expect(screen.queryByTestId('needs-answer')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(list.undoMany).toHaveBeenCalled());
  });

  it('shows totals in another currency of the accounts', async () => {
    list.listTransactions.mockResolvedValue({ ...makeTransactions(), currencies: ['CAD', 'INR'] });
    renderPage('/spending?tab=transactions');
    fireEvent.change(await screen.findByLabelText('Show totals in'), { target: { value: 'INR' } });
    await waitFor(() => expect(periods.setCurrency).toHaveBeenCalledWith('INR'));
    await waitFor(() => expect(periods.getSpendingPeriod).toHaveBeenCalledTimes(2));
  });

  it('shows the page for somebody with old statements only', async () => {
    spending.getSpendingSummary.mockResolvedValue(makeEmptySummary());
    renderPage();
    expect(await screen.findByTestId('spending-toolbar')).toBeInTheDocument();
    expect(screen.queryByTestId('spending-empty')).not.toBeInTheDocument();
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
    await waitFor(() => expect(list.changeMany).toHaveBeenLastCalledWith({ ids: ['tx1'], treatAs: 'leave_out', applyTo: 'all' }));
    await waitFor(() => expect(details.getByRole('button', { name: 'Investment' })).toBeEnabled());
    fireEvent.click(details.getByRole('radio', { name: 'Just this one' }));
    fireEvent.click(details.getByRole('button', { name: 'Investment' }));
    await waitFor(() => expect(list.changeMany).toHaveBeenLastCalledWith({ ids: ['tx1'], treatAs: 'investment', applyTo: 'one' }));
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
    renderPage('/spending?tab=transactions');
    const details = await openDetails(/Example Cafe/);
    const select = details.getByLabelText('Category for Example Cafe');
    fireEvent.change(select, { target: { value: 'groceries' } });
    await waitFor(() => expect(list.changeMany).toHaveBeenCalledWith({ ids: ['tx1'], category: 'groceries', applyTo: 'all' }));
    await waitFor(() => expect(select).toBeEnabled());

    spending.createCategory.mockRejectedValueOnce(new ApiError('x', { status: 409 })).mockResolvedValueOnce({ key: 'c_tea', label: 'Tea' });
    fireEvent.change(select, { target: { value: '__new__' } });
    fireEvent.change(details.getByLabelText('New category name'), { target: { value: 'Tea' } });
    fireEvent.click(details.getByRole('button', { name: 'Add and use' }));
    expect(await details.findByRole('alert')).toHaveTextContent('"Tea" already exists.');
    fireEvent.click(details.getByRole('button', { name: 'Add and use' }));
    await waitFor(() => expect(list.changeMany).toHaveBeenLastCalledWith({ ids: ['tx1'], category: 'c_tea', applyTo: 'all' }));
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
    expect(list.changeMany).not.toHaveBeenCalled();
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

  const three = () => [
    makeTransaction({ id: 'a', merchant: 'Example Cafe', amount: 10, category: 'other' }),
    makeTransaction({ id: 'b', merchant: 'Sample Shop', amount: 20, category: 'other' }),
    makeTransaction({ id: 'c', merchant: 'Demo Pay', amount: 30, direction: 'in', countsAs: 'income' }),
  ];
  const box = (name: RegExp) => screen.findByRole('checkbox', { name });

  it('shows a category at once and keeps the details open, although the row leaves the filter', async () => {
    let finish: (value: unknown) => void = () => undefined;
    list.changeMany.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    list.listTransactions.mockResolvedValue(makeTransactions(three()));
    renderPage('/spending?tab=transactions&category=other');
    const details = await openDetails(/Example Cafe/);
    fireEvent.click(details.getByRole('radio', { name: 'Just this one' }));
    fireEvent.change(details.getByLabelText('Category for Example Cafe'), { target: { value: 'groceries' } });
    // Before the answer: the row already says so.
    expect(await screen.findByRole('button', { name: /Example Cafe.*Groceries/ })).toBeInTheDocument();
    expect(list.changeMany).toHaveBeenCalledWith({ ids: ['a'], category: 'groceries', applyTo: 'one' });
    list.listTransactions.mockResolvedValue(makeTransactions(three().slice(1)));
    finish({ changed: 1, alsoChanged: 0, skipped: 0, undo: { rows: [] } });
    expect(await screen.findByTestId('change-note')).toHaveTextContent('Groceries: 1 transaction changed.');
    await waitFor(() => expect(screen.getByTestId('transactions-note')).toHaveTextContent('2 transactions'));
    expect(screen.getAllByTestId('transaction-row')[0]).toHaveTextContent('Example Cafe');
    expect(screen.getByTestId('transaction-details')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    expect(screen.getAllByTestId('transaction-row')).toHaveLength(2);
  });

  it('puts the row back and says so when a category cannot be saved', async () => {
    list.changeMany.mockRejectedValue(new Error('500 <html>'));
    renderPage('/spending?tab=transactions');
    const details = await openDetails(/Example Cafe/);
    fireEvent.change(details.getByLabelText('Category for Example Cafe'), { target: { value: 'groceries' } });
    expect(await details.findByRole('alert')).toHaveTextContent("Couldn't save that, so nothing was changed. Try again.");
    expect(details.getByLabelText('Category for Example Cafe')).toHaveValue('dining');
    expect(screen.queryByTestId('change-note')).not.toBeInTheDocument();
  });

  it('sorts, and shows the day on each row when the list is not in date order', async () => {
    renderPage('/spending?tab=transactions');
    await screen.findByTestId('day-heading');
    expect(lastQuery()).not.toHaveProperty('sort');
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'amount desc' } });
    await waitFor(() => expect(lastQuery()).toMatchObject({ sort: 'amount', direction: 'desc', page: 1 }));
    expect(screen.queryByTestId('day-heading')).not.toBeInTheDocument();
    expect(screen.getByTestId('transaction-row')).toHaveTextContent('Dec 10');
  });

  it('changes everything picked in one go, and undoes it', async () => {
    list.listTransactions.mockResolvedValue(makeTransactions(three()));
    list.changeMany.mockResolvedValue({ changed: 2, alsoChanged: 0, skipped: 1, undo: { rows: ['before'] } });
    renderPage('/spending?tab=transactions');
    fireEvent.click(await box(/^Pick Example Cafe/));
    expect(within(screen.getByTestId('bulk-bar')).getByRole('option', { name: 'Spending' })).toBeInTheDocument();
    fireEvent.click(await box(/^Select all/));
    const bar = within(screen.getByTestId('bulk-bar'));
    expect(screen.getByTestId('bulk-bar')).toHaveTextContent('3 picked');
    // In and out together: a refund can't be right for both.
    expect(bar.queryByRole('option', { name: 'Refund' })).not.toBeInTheDocument();
    expect(bar.getByRole('button', { name: 'Apply to 3' })).toBeDisabled();
    fireEvent.change(bar.getByLabelText('Set category'), { target: { value: 'home' } });
    fireEvent.click(bar.getByRole('button', { name: 'Apply to 3' }));
    await waitFor(() => expect(list.changeMany).toHaveBeenCalledWith({ ids: ['a', 'b', 'c'], category: 'home', applyTo: 'one' }));
    expect(await screen.findByTestId('change-note')).toHaveTextContent('Home: 2 transactions changed. 1 left as it was');
    expect(screen.queryByTestId('bulk-bar')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(list.undoMany).toHaveBeenCalledWith({ rows: ['before'] }));
    expect(await screen.findByText(/^Undone/)).toBeInTheDocument();
  });

  it('picks every match beyond the page, and lets go of them when the list changes', async () => {
    list.listTransactions.mockResolvedValue(makeTransactions(three(), { total: 5, pageSize: 3 }));
    list.listEvery.mockResolvedValue([...three(), makeTransaction({ id: 'd' }), makeTransaction({ id: 'e' })]);
    renderPage('/spending?tab=transactions');
    fireEvent.click(await box(/^Select this page/));
    fireEvent.click(screen.getByRole('button', { name: 'Select all 5 in this list' }));
    await waitFor(() => expect(screen.getByTestId('bulk-bar')).toHaveTextContent('5 picked'));
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'name asc' } });
    expect(screen.getByTestId('bulk-bar')).toHaveTextContent('5 picked');
    fireEvent.click(within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: /^Income/ }));
    expect(screen.queryByTestId('bulk-bar')).not.toBeInTheDocument();
  });

  it('keeps what was picked when saving fails', async () => {
    list.listTransactions.mockResolvedValue(makeTransactions(three()));
    list.changeMany.mockRejectedValue(new Error('nope'));
    renderPage('/spending?tab=transactions');
    fireEvent.click(await box(/^Pick Sample Shop/));
    const bar = within(screen.getByTestId('bulk-bar'));
    fireEvent.change(bar.getByLabelText('Count as'), { target: { value: 'investment' } });
    fireEvent.click(bar.getByRole('checkbox', { name: /same names/ }));
    fireEvent.click(bar.getByRole('button', { name: 'Apply to 1' }));
    expect(await bar.findByRole('alert')).toHaveTextContent("Couldn't save that, so nothing was changed.");
    expect(list.changeMany).toHaveBeenCalledWith({ ids: ['b'], treatAs: 'investment', applyTo: 'all' });
    expect(await box(/^Pick Sample Shop/)).toBeChecked();
  });
});
