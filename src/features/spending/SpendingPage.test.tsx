import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { makeEmptySummary, makeSummary } from '@/features/spending/testFixtures';

const getSpendingSummary = vi.fn();
const setMerchantCategory = vi.fn();
const syncSpendingTransactions = vi.fn();
const listWidgetTokens = vi.fn().mockResolvedValue({ tokens: [] });

vi.mock('@/services/spending', () => ({
  spendingService: {
    getSpendingSummary: (...a: unknown[]) => getSpendingSummary(...a),
    setMerchantCategory: (...a: unknown[]) => setMerchantCategory(...a),
    syncSpendingTransactions: (...a: unknown[]) => syncSpendingTransactions(...a),
    listWidgetTokens: (...a: unknown[]) => listWidgetTokens(...a),
    createWidgetToken: vi.fn(),
    revokeWidgetToken: vi.fn(),
    createSpendingLinkToken: vi.fn(),
    exchangeSpendingPublicToken: vi.fn(),
  },
}));

vi.mock('react-plaid-link', () => ({
  usePlaidLink: () => ({ open: vi.fn(), ready: false, exit: vi.fn(), error: null, submit: vi.fn() }),
}));

import SpendingPage from '@/features/spending/SpendingPage';

describe('SpendingPage', () => {
  afterEach(() => {
    vi.clearAllMocks();
    listWidgetTokens.mockResolvedValue({ tokens: [] });
  });

  it('shows totals, breakdowns, the daily chart, recent purchases and freshness', async () => {
    getSpendingSummary.mockResolvedValue(makeSummary());
    render(<SpendingPage />);

    expect(await screen.findByTestId('month-total')).toHaveTextContent('$1,234.56');
    expect(screen.getByTestId('today-total')).toHaveTextContent('$42.50');
    expect(screen.getByTestId('week-total')).toHaveTextContent('$310.25');
    expect(screen.getByTestId('month-delta')).toHaveTextContent('$235 more than this point last month');
    expect(screen.getByTestId('category-row-groceries')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Spending by card' })).toHaveTextContent('Example Visa');
    expect(screen.getAllByTestId('daily-bar')).toHaveLength(30);
    expect(screen.getByText('Example Grocer')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Data sources' })).toHaveTextContent('Example Bank (Plaid)');
    expect(screen.getByTestId('other-currencies')).toHaveTextContent('USD');
    expect(screen.getByRole('button', { name: /Connect a card/ })).toBeInTheDocument();
    expect(screen.getByText(/Fridge tablet & phone widget/)).toBeInTheDocument();

    const tz = getSpendingSummary.mock.calls[0]?.[0];
    expect(typeof tz).toBe('string');
    expect(tz).not.toBe('');
  });

  it('re-categorises a merchant and refetches', async () => {
    getSpendingSummary.mockResolvedValue(makeSummary());
    setMerchantCategory.mockResolvedValue({ updated: 3 });
    render(<SpendingPage />);

    fireEvent.change(await screen.findByLabelText('Category for Sample Cafe'), {
      target: { value: 'groceries' },
    });
    await waitFor(() => expect(setMerchantCategory).toHaveBeenCalledWith('Sample Cafe', 'groceries'));
    await waitFor(() => expect(getSpendingSummary).toHaveBeenCalledTimes(2));
  });

  it('syncs now and refetches', async () => {
    getSpendingSummary.mockResolvedValue(makeSummary());
    syncSpendingTransactions.mockResolvedValue({ added: 3, modified: 1, removed: 0 });
    render(<SpendingPage />);
    await screen.findByTestId('month-total');

    fireEvent.click(screen.getByRole('button', { name: /Sync now/ }));
    expect(await screen.findByText('Synced: 3 new, 1 updated, 0 removed.')).toBeInTheDocument();
    expect(getSpendingSummary).toHaveBeenCalledTimes(2);
  });

  it('shows the empty state when nothing is connected', async () => {
    getSpendingSummary.mockResolvedValue(makeEmptySummary());
    render(<SpendingPage />);
    expect(await screen.findByTestId('spending-empty')).toHaveTextContent('No card spending yet');
    expect(screen.queryByTestId('month-total')).not.toBeInTheDocument();
  });

  it('shows a friendly error with retry', async () => {
    getSpendingSummary.mockRejectedValueOnce(new Error('502 Bad Gateway <html>'));
    getSpendingSummary.mockResolvedValueOnce(makeSummary());
    render(<SpendingPage />);
    expect(await screen.findByText(/Couldn't load your spending/)).toBeInTheDocument();
    expect(screen.queryByText(/Bad Gateway/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('month-total')).toBeInTheDocument();
  });
});
