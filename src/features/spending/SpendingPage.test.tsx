import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { makeEmptySummary, makeSummary } from '@/features/spending/testFixtures';

vi.mock('lightweight-charts', async () => (await import('@/test/lightweightChartsMock')).lightweightChartsModule());

const getSpendingSummary = vi.fn();
const setMerchantCategory = vi.fn();
const syncSpendingTransactions = vi.fn();
const listWidgetTokens = vi.fn().mockResolvedValue({ tokens: [] });
const createCategory = vi.fn();
const deleteCategory = vi.fn();
const recategorize = vi.fn();
const setPayeeTreatment = vi.fn();
const listLeftOut = vi.fn().mockResolvedValue(null);
const listMatches = vi.fn().mockRejectedValue(new Error('Not found'));
const decideMatch = vi.fn();

vi.mock('@/services/spending', () => ({
  spendingService: {
    getSpendingSummary: (...a: unknown[]) => getSpendingSummary(...a),
    setMerchantCategory: (...a: unknown[]) => setMerchantCategory(...a),
    syncSpendingTransactions: (...a: unknown[]) => syncSpendingTransactions(...a),
    listWidgetTokens: (...a: unknown[]) => listWidgetTokens(...a),
    createCategory: (...a: unknown[]) => createCategory(...a),
    deleteCategory: (...a: unknown[]) => deleteCategory(...a),
    recategorize: (...a: unknown[]) => recategorize(...a),
    setPayeeTreatment: (...a: unknown[]) => setPayeeTreatment(...a),
    listLeftOut: (...a: unknown[]) => listLeftOut(...a),
    listMatches: (...a: unknown[]) => listMatches(...a),
    decideMatch: (...a: unknown[]) => decideMatch(...a),
    createWidgetToken: vi.fn(),
    revokeWidgetToken: vi.fn(),
    createSpendingLinkToken: vi.fn(),
    exchangeSpendingPublicToken: vi.fn(),
  },
}));

vi.mock('react-plaid-link', () => ({
  usePlaidLink: () => ({ open: vi.fn(), ready: false, exit: vi.fn(), error: null, submit: vi.fn() }),
}));

// This file covers a backend without the redesign endpoints (they answer 404): the page
// draws this month from the summary. The period view is covered in SpendingPage.period.test.tsx.
vi.mock('@/services/spendingPeriod', () => {
  const notDeployed = () => Promise.reject(Object.assign(new Error('Not found'), { status: 404 }));
  return {
    isEndpointMissing: (error: unknown) => (error as { status?: number } | null)?.status === 404,
    spendingPeriodService: { getSpendingPeriod: notDeployed, getRecurring: notDeployed, getSpendingMonthly: notDeployed, setCancelPlan: notDeployed },
  };
});

import SpendingPage from '@/features/spending/SpendingPage';
import { ApiError } from '@/lib/api/errors';

function renderPage() {
  return render(
    <MemoryRouter>
      <SpendingPage />
    </MemoryRouter>,
  );
}

/** The page's own tabs: Activity, Recurring, To review. */
async function openTab(name: RegExp) {
  fireEvent.click(await screen.findByRole('radio', { name }));
}

describe('SpendingPage', () => {
  afterEach(() => {
    vi.clearAllMocks();
    listWidgetTokens.mockResolvedValue({ tokens: [] });
  });

  it('names Plaid only on a bank linked through Plaid', async () => {
    getSpendingSummary.mockResolvedValue(
      makeSummary({
        sources: [
          { source: 'plaid', institution: 'Example Bank', lastSyncAt: '2026-12-14T14:00:00.000Z', status: 'ok' },
          { source: 'gmail', institution: 'Gmail bank alerts', lastSyncAt: '2026-12-14T14:00:00.000Z', status: 'ok' },
        ],
      }),
    );
    renderPage();
    await screen.findByTestId('month-total');
    const lines = Array.from(screen.getByRole('list', { name: 'Data sources' }).querySelectorAll('li')).map((li) => li.textContent ?? '');
    expect(lines.find((l) => l.includes('Example Bank'))).toContain('Example Bank (Plaid): synced');
    expect(lines.find((l) => l.includes('Gmail bank alerts'))).toContain('Gmail bank alerts: synced');
    expect(lines.join(' ')).not.toContain('alerts (Plaid)');
  });

  it('shows totals, breakdowns, the daily chart, recent purchases and freshness', async () => {
    getSpendingSummary.mockResolvedValue(makeSummary());
    renderPage();

    expect(await screen.findByTestId('month-total')).toHaveTextContent('$1,234.56');
    expect(screen.getByTestId('today-total')).toHaveTextContent('$42.50');
    expect(screen.getByTestId('week-total')).toHaveTextContent('$310.25');
    expect(screen.getByTestId('month-delta')).toHaveTextContent('$235 more than this point last month');
    expect(screen.getByTestId('category-row-groceries')).toBeInTheDocument();
    // The old "By card" card is gone; the split is on the purchase chips when there is more than one card.
    expect(screen.queryByRole('list', { name: 'Spending by card' })).not.toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Spending sections' })).toBeInTheDocument();
    // The daily chart has one mark per day of the summary's 30 days (read here from its table for screen readers).
    expect(screen.getByTestId('daily-chart').querySelectorAll('tbody tr')).toHaveLength(30);
    // Nothing that needs the missing endpoints is offered.
    expect(screen.queryByTestId('date-range')).not.toBeInTheDocument();
    expect(screen.queryByTestId('savings-finder')).not.toBeInTheDocument();
    expect(screen.queryByTestId('worth-a-look')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Example Grocer')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Data sources' })).toHaveTextContent('Example Bank (Plaid)');
    expect(screen.getByTestId('other-currencies')).toHaveTextContent('USD');
    // No money in on this summary: no panel.
    expect(screen.queryByTestId('money-in')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Manage accounts/ })).toHaveAttribute('href', '/connections');
    // Widget links moved to Settings; cards are added on Connections.
    expect(screen.queryByText(/Fridge tablet & phone widget/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Connect a card/ })).not.toBeInTheDocument();

    const tz = getSpendingSummary.mock.calls[0]?.[0];
    expect(typeof tz).toBe('string');
    expect(tz).not.toBe('');
  });

  it('shows money in apart from spending', async () => {
    getSpendingSummary.mockResolvedValue(
      makeSummary({
        moneyIn: {
          month: { total: 2500, count: 2 },
          recent: [
            {
              id: 'mi1',
              date: '2026-12-10',
              description: 'Example Payroll',
              amount: 2000,
              currency: 'CAD',
              accountLabel: 'Example Bank ••0001',
              source: 'gmail',
            },
          ],
          otherCurrencies: [{ currency: 'INR', monthTotal: 50000 }],
        },
      }),
    );
    renderPage();
    // Money in is a thing to check, not to read every day: it sits on To review.
    expect(await screen.findByTestId('left-over')).toHaveTextContent('$1,265');
    expect(screen.queryByTestId('money-in')).not.toBeInTheDocument();
    await openTab(/To review/);
    const panel = await screen.findByTestId('money-in');
    expect(panel).toHaveTextContent('$2,500.00');
    expect(panel).toHaveTextContent('none of this is subtracted from spending');
    expect(panel).toHaveTextContent('INR');
    expect(screen.getByRole('list', { name: 'Money in' })).toHaveTextContent('Example Payroll');
    await openTab(/Activity/);
    expect(screen.getByTestId('month-total')).toHaveTextContent('$1,234.56');
  });

  it('re-categorises a merchant and refetches', async () => {
    getSpendingSummary.mockResolvedValue(makeSummary());
    setMerchantCategory.mockResolvedValue({ updated: 3 });
    renderPage();

    fireEvent.change(await screen.findByLabelText('Category for Sample Cafe'), {
      target: { value: 'groceries' },
    });
    await waitFor(() => expect(setMerchantCategory).toHaveBeenCalledWith('Sample Cafe', 'groceries'));
    await waitFor(() => expect(getSpendingSummary).toHaveBeenCalledTimes(2));
  });

  it('leaves a payee out of spending or income, and counts one again', async () => {
    getSpendingSummary.mockResolvedValue(
      makeSummary({
        moneyIn: {
          month: { total: 400, count: 1 },
          otherCurrencies: [],
          recent: [{ id: 'mi1', date: '2026-12-10', description: 'Example wire', amount: 400, currency: 'CAD', accountLabel: 'Example Bank', source: 'statement' }],
        },
      }),
    );
    listLeftOut.mockResolvedValue({
      payees: [
        { payee: 'E-transfer EXAMPLE PERSON', direction: 'debit', countAs: 'spending', currency: 'CAD', count: 2, total: 900, lastDate: '2026-12-02' },
      ],
      countPeople: true,
    });
    setPayeeTreatment.mockResolvedValue({ updated: 1 });
    renderPage();

    await waitFor(() => expect(listLeftOut).toHaveBeenCalled());
    fireEvent.change(await screen.findByLabelText('Category for Sample Cafe'), { target: { value: '__not_spending__' } });
    await waitFor(() => expect(setPayeeTreatment).toHaveBeenLastCalledWith('Sample Cafe', 'debit', 'leave_out'));
    await openTab(/To review/);
    fireEvent.click(await screen.findByRole('button', { name: 'Count E-transfer EXAMPLE PERSON as spending' }));
    await waitFor(() => expect(setPayeeTreatment).toHaveBeenLastCalledWith('E-transfer EXAMPLE PERSON', 'debit', 'count'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Example wire is not income' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Example wire is not income' }));
    await waitFor(() => expect(setPayeeTreatment).toHaveBeenLastCalledWith('Example wire', 'credit', 'leave_out'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Example wire is a refund' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Example wire is a refund' }));
    await waitFor(() => expect(setPayeeTreatment).toHaveBeenLastCalledWith('Example wire', 'credit', 'refund'));
    const people = screen.getByRole('checkbox', { name: 'Count payments to people as spending' });
    await waitFor(() => expect(people).toBeEnabled());
    fireEvent.click(people);
    await waitFor(() => expect(setPayeeTreatment).toHaveBeenLastCalledWith('*', 'debit', 'leave_out'));
  });

  it('asks about unsure matches and lets automatic ones be undone', async () => {
    getSpendingSummary.mockResolvedValue(makeSummary());
    const side = (id: string, description: string, account: string) => ({ id, date: '2026-12-02', description, account, source: 'statement' });
    const unsure = { type: 'card_payment', amount: 100, currency: 'CAD', a: side('a1', 'EXAMPLE BILL', 'Example Bank'), b: side('b1', 'PAYMENT', 'Sample Card') };
    const linked = { type: 'duplicate', amount: 5, currency: 'CAD', a: side('a2', 'SAMPLE BUS', 'Sample Card'), b: side('b2', 'SAMPLE BUS FARE', 'Sample Card') };
    listMatches.mockResolvedValue({ suggested: [unsure], matched: [linked] });
    decideMatch.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('nope'));
    renderPage();

    // The tab says how many matches wait for an answer.
    await openTab(/To review · 1/);
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, match EXAMPLE BILL' }));
    await waitFor(() => expect(decideMatch).toHaveBeenLastCalledWith(unsure, 'same'));
    fireEvent.click(screen.getByText('Matched automatically or by you (1)'));
    const undo = screen.getByRole('button', { name: 'Undo match for SAMPLE BUS' });
    await waitFor(() => expect(undo).toBeEnabled());
    fireEvent.click(undo);
    await waitFor(() => expect(decideMatch).toHaveBeenLastCalledWith(linked, 'separate'));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save your answer. Try again.");
    listMatches.mockRejectedValue(new Error('Not found'));
  });

  it('hides payee choices when the backend does not offer them', async () => {
    getSpendingSummary.mockResolvedValue(makeSummary());
    listLeftOut.mockResolvedValue(null);
    renderPage();
    await screen.findByLabelText('Category for Sample Cafe');
    expect(screen.queryByText('Not spending (own transfer)')).not.toBeInTheDocument();
    expect(screen.queryByTestId('left-out')).not.toBeInTheDocument();
  });

  it('adds a custom category from the dropdown and labels it in the chart', async () => {
    const custom = { key: 'c_car_wash', label: 'Car wash' };
    const base = makeSummary();
    getSpendingSummary.mockResolvedValueOnce(base).mockResolvedValue({
      ...base,
      customCategories: [custom],
      byCategory: [{ category: 'c_car_wash', total: 12, count: 1 }, ...base.byCategory],
    });
    createCategory.mockResolvedValue(custom);
    setMerchantCategory.mockResolvedValue({ updated: 1 });
    renderPage();

    fireEvent.change(await screen.findByLabelText('Category for Sample Cafe'), { target: { value: '__new__' } });
    fireEvent.change(screen.getByLabelText('New category name'), { target: { value: 'Car wash' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add and use' }));
    await waitFor(() => expect(createCategory).toHaveBeenCalledWith('Car wash'));
    await waitFor(() => expect(setMerchantCategory).toHaveBeenCalledWith('Sample Cafe', 'c_car_wash'));
    expect(await screen.findByTestId('category-row-c_car_wash')).toHaveTextContent('Car wash');
    expect(screen.getByTestId('custom-categories')).toHaveTextContent('Car wash');
  });

  it('says when a new category name already exists', async () => {
    getSpendingSummary.mockResolvedValue(makeSummary());
    createCategory.mockRejectedValue(new ApiError('x', { status: 409 }));
    renderPage();
    fireEvent.change(await screen.findByLabelText('Category for Sample Cafe'), { target: { value: '__new__' } });
    fireEvent.change(screen.getByLabelText('New category name'), { target: { value: 'Dining' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add and use' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('"Dining" already exists.');
  });

  it('removes a custom category and refetches', async () => {
    getSpendingSummary.mockResolvedValue({ ...makeSummary(), customCategories: [{ key: 'c_kids', label: 'Kids' }] });
    deleteCategory.mockResolvedValue({ deleted: true, moved: 2 });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove category Kids' }));
    await waitFor(() => expect(deleteCategory).toHaveBeenCalledWith('c_kids'));
    expect(await screen.findByText(/Removed Kids\. 2 purchases went back/)).toBeInTheDocument();
  });

  it('re-runs automatic categories', async () => {
    getSpendingSummary.mockResolvedValue(makeSummary());
    recategorize.mockResolvedValue({ updated: 4 });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Re-run auto categories' }));
    expect(await screen.findByText('Updated 4 purchases.')).toBeInTheDocument();
    await waitFor(() => expect(getSpendingSummary).toHaveBeenCalledTimes(2));
  });

  it('syncs now and refetches', async () => {
    getSpendingSummary.mockResolvedValue(makeSummary());
    syncSpendingTransactions.mockResolvedValue({ added: 3, modified: 1, removed: 0 });
    renderPage();
    await screen.findByTestId('month-total');

    fireEvent.click(screen.getByRole('button', { name: /Sync now/ }));
    expect(await screen.findByText('Synced: 3 new, 1 updated, 0 removed.')).toBeInTheDocument();
    expect(getSpendingSummary).toHaveBeenCalledTimes(2);
  });

  it('shows the empty state when nothing is connected', async () => {
    getSpendingSummary.mockResolvedValue(makeEmptySummary());
    renderPage();
    expect(await screen.findByTestId('spending-empty')).toHaveTextContent('No spending yet');
    expect(screen.queryByTestId('month-total')).not.toBeInTheDocument();
  });

  it('shows a friendly error with retry', async () => {
    getSpendingSummary.mockRejectedValueOnce(new Error('502 Bad Gateway <html>'));
    getSpendingSummary.mockResolvedValueOnce(makeSummary());
    renderPage();
    expect(await screen.findByText(/Couldn't load your spending/)).toBeInTheDocument();
    expect(screen.queryByText(/Bad Gateway/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('month-total')).toBeInTheDocument();
  });
});
