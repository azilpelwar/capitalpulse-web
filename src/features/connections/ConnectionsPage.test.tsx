import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const getBrokerStatus = vi.fn();
const getPlaidInstitutions = vi.fn();
const syncSpendingTransactions = vi.fn();

vi.mock('@/services/broker', () => ({
  brokerService: {
    getBrokerStatus: (...a: unknown[]) => getBrokerStatus(...a),
    getPlaidInstitutions: (...a: unknown[]) => getPlaidInstitutions(...a),
    syncPlaidHoldings: vi.fn(),
    syncAllPlaidHoldings: vi.fn(),
    disconnectPlaidInstitution: vi.fn(),
    initiateKiteAuth: vi.fn(),
    createPlaidLinkToken: vi.fn(),
    exchangePlaidPublicToken: vi.fn(),
  },
}));

vi.mock('@/services/spending', () => ({
  spendingService: {
    syncSpendingTransactions: (...a: unknown[]) => syncSpendingTransactions(...a),
    createSpendingLinkToken: vi.fn(),
    exchangeSpendingPublicToken: vi.fn(),
  },
}));

vi.mock('react-plaid-link', () => ({
  usePlaidLink: () => ({ open: vi.fn(), ready: false, exit: vi.fn(), error: null, submit: vi.fn() }),
}));

import ConnectionsPage from '@/features/connections/ConnectionsPage';

function renderAt(path = '/connections') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ConnectionsPage />
    </MemoryRouter>,
  );
}

const institutions = [
  { item_id: '1', institution_name: 'Wealthsimple', purpose: 'investments', accounts: [] },
  {
    item_id: '2',
    institution_name: 'MBNA',
    purpose: 'spending',
    accounts: [
      { account_name: 'MBNA Mastercard', account_type: 'credit_card', mask: '1234' },
      { account_name: 'Everyday', account_type: 'checking', mask: '5678' },
    ],
  },
  // Older backend: no purpose = investments.
  { item_id: '3', institution_name: 'Questrade', accounts: [] },
];

describe('ConnectionsPage', () => {
  afterEach(() => vi.clearAllMocks());

  it('buckets Plaid links into Investments and Spending', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions });
    renderAt();

    const investments = screen.getByTestId('bucket-investments');
    const spending = screen.getByTestId('bucket-spending');
    expect(await within(investments).findByText('Wealthsimple')).toBeInTheDocument();
    expect(within(investments).getByText('Questrade')).toBeInTheDocument();
    expect(within(investments).queryByText('MBNA')).not.toBeInTheDocument();

    expect(await within(spending).findByText('MBNA')).toBeInTheDocument();
    expect(within(spending).queryByText('Wealthsimple')).not.toBeInTheDocument();
    expect(within(spending).getByText('MBNA Mastercard (credit card)')).toBeInTheDocument();
    expect(within(spending).getByText('Everyday (chequing)')).toBeInTheDocument();
    // Card links have no holdings to sync.
    expect(within(spending).queryByRole('button', { name: /^Sync$/ })).not.toBeInTheDocument();
    expect(within(spending).getByRole('link', { name: 'Spending dashboard' })).toHaveAttribute('href', '/spending');
  });

  it('opens one Add connection dialog with investment, card and Zerodha options', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt();

    fireEvent.click(screen.getByRole('button', { name: /Add connection/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Investment account')).toBeInTheDocument();
    expect(within(dialog).getByText('Bank account or credit card')).toBeInTheDocument();
    expect(within(dialog).getByText('Zerodha (India)')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('opens the dialog from ?add=1', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt('/connections?add=1');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('syncs card transactions from the Spending section', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    syncSpendingTransactions.mockResolvedValue({ added: 2, modified: 0, removed: 0 });
    renderAt();

    fireEvent.click(screen.getByRole('button', { name: /Sync transactions/ }));
    expect(await screen.findByText('Transactions synced: 2 new, 0 updated, 0 removed.')).toBeInTheDocument();
  });
});
