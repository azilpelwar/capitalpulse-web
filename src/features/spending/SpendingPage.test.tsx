import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

vi.mock('@/services/spendingTransactions', () => {
  const notDeployed = () => Promise.reject(Object.assign(new Error('Not found'), { status: 404 }));
  return { spendingTransactionsService: { listTransactions: notDeployed, getAttention: notDeployed, setCountsAs: notDeployed } };
});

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

function renderPage() {
  return render(
    <MemoryRouter>
      <SpendingPage />
    </MemoryRouter>,
  );
}

/** The page's own tabs: Overview, Transactions, Recurring. */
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

  it('shows totals, breakdowns, the daily chart and freshness', async () => {
    getSpendingSummary.mockResolvedValue(makeSummary());
    renderPage();

    expect(await screen.findByTestId('month-total')).toHaveTextContent('$1,234.56');
    expect(screen.getByTestId('month-delta')).toHaveTextContent('$235 more than this point last month');
    expect(screen.getByTestId('category-row-groceries')).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Spending sections' })).toBeInTheDocument();
    // One bar per day of the summary's 30 days.
    expect(within(screen.getByRole('group', { name: 'Spending by day' })).getAllByRole('button')).toHaveLength(30);
    // Nothing that needs the missing endpoints is offered.
    expect(screen.queryByTestId('period-picker')).not.toBeInTheDocument();
    expect(screen.queryByTestId('savings-finder')).not.toBeInTheDocument();
    expect(screen.queryByTestId('worth-a-look')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Data sources' })).toHaveTextContent('Example Bank (Plaid)');
    expect(screen.getByTestId('other-currencies')).toHaveTextContent('USD');
    expect(screen.getByRole('link', { name: /Manage accounts/ })).toHaveAttribute('href', '/connections');
    // Widget links moved to Settings; cards are added on Connections.
    expect(screen.queryByText(/Fridge tablet & phone widget/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Connect a card/ })).not.toBeInTheDocument();

    const tz = getSpendingSummary.mock.calls[0]?.[0];
    expect(typeof tz).toBe('string');
    expect(tz).not.toBe('');
  });

  it('removes a custom category and refetches', async () => {
    getSpendingSummary.mockResolvedValue({ ...makeSummary(), customCategories: [{ key: 'c_kids', label: 'Kids' }] });
    deleteCategory.mockResolvedValue({ deleted: true, moved: 2 });
    renderPage();
    await openTab(/Transactions/);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove category Kids' }));
    expect(deleteCategory).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove it' }));
    await waitFor(() => expect(deleteCategory).toHaveBeenCalledWith('c_kids'));
    expect(await screen.findByText(/Removed Kids\. 2 purchases went back/)).toBeInTheDocument();
  });

  it('re-runs automatic categories', async () => {
    getSpendingSummary.mockResolvedValue(makeSummary());
    recategorize.mockResolvedValue({ updated: 4 });
    renderPage();
    await openTab(/Transactions/);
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
