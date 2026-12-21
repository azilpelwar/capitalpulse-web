import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
    createSpendingLinkToken: vi.fn().mockResolvedValue({ link_token: 'link-sandbox-example' }),
    exchangeSpendingPublicToken: vi.fn(),
  },
}));

const getGmailStatus = vi.fn();
vi.mock('@/services/gmail', () => ({
  gmailService: {
    getGmailStatus: (...a: unknown[]) => getGmailStatus(...a),
    listSpendingAccounts: vi.fn().mockResolvedValue([]),
    listCsvMappings: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/services/questrade', () => ({
  questradeService: {
    getQuestradeStatus: vi.fn().mockResolvedValue({ connected: false, needsReconnect: false, lastSyncAt: null, holdings: 0 }),
    connectQuestrade: vi.fn(),
    syncQuestrade: vi.fn(),
    disconnectQuestrade: vi.fn(),
  },
}));

let plaidConfig: { onExit?: (err: unknown, meta: unknown) => void } | null = null;
vi.mock('react-plaid-link', () => ({
  usePlaidLink: (config: { onExit?: (err: unknown, meta: unknown) => void }) => {
    plaidConfig = config;
    return { open: vi.fn(), ready: false, exit: vi.fn(), error: null, submit: vi.fn() };
  },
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
  beforeEach(() => {
    getGmailStatus.mockResolvedValue({
      enabled: true,
      connected: false,
      email: null,
      status: null,
      banks: [],
      extraSenders: [],
      lastSyncAt: null,
      lastSuccessAt: null,
      backfill: { status: 'pending', processed: 0 },
      counts: { parsed: 0, unmatched: 0, ignored: 0 },
      catalog: [{ id: 'rbc', name: 'RBC Royal Bank', country: 'CA', parser: true }],
    });
  });

  it('RBC: the app picks statements, alert emails and iPhone taps, with RBC preselected for Gmail', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt('/connections?add=1');
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'RBC Royal Bank' }));
    const steps = within(dialog).getByTestId('alert-steps');
    expect(steps).toHaveTextContent('Import past transactions');
    expect(steps).toHaveTextContent('Keep up with alert emails');
    expect(steps).toHaveTextContent('Apple Pay taps on iPhone');
    expect(within(dialog).queryByRole('button', { name: 'Connect' })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Set up Gmail' }));
    expect(await within(dialog).findByText('Which banks should we look for?')).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: /RBC Royal Bank/ })).toBeChecked();
  });

  it('RBC: Import statement opens the importer on RBC download steps', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt('/connections?add=1');
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'RBC Royal Bank' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Import statement' }));
    expect(await screen.findByTestId('download-steps')).toHaveTextContent('Get your RBC Royal Bank CSV');
  });

  it('a Plaid bank falls back to statements and alerts when Plaid fails', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt('/connections?add=1');
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'TD Canada Trust' }));
    expect(within(dialog).queryByTestId('plaid-fallback')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /Connect/ }));
    await waitFor(() => expect(plaidConfig?.onExit).toBeDefined());
    act(() => plaidConfig?.onExit?.({ error_code: 'INSTITUTION_ERROR' }, {}));
    expect(await within(dialog).findByTestId('plaid-fallback')).toHaveTextContent("Plaid couldn't connect TD Canada Trust.");
  });

  it('banks Plaid often fails show the fallback up front', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt('/connections?add=1');
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'MBNA' }));
    expect(within(dialog).getByTestId('plaid-fallback')).toHaveTextContent('Plaid often can');
  });

  it('opens straight on the Gmail step from ?add=gmail', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt('/connections?add=gmail');
    expect(await screen.findByText('Which banks should we look for?')).toBeInTheDocument();
  });

  it('shows the Gmail connected notice after the Google callback', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt('/connections?gmail=connected');
    expect(await screen.findByText(/Gmail connected\. New bank alerts show up/)).toBeInTheDocument();
  });

  it('opens statement import from the Spending section', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt();
    fireEvent.click(screen.getByRole('button', { name: /Import statement/ }));
    expect(await screen.findByRole('heading', { name: 'Import a statement' })).toBeInTheDocument();
  });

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

  it('one Add connection: search, and the method follows the pick', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt();

    fireEvent.click(screen.getByRole('button', { name: /Add connection/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'wealth' } });
    expect(within(dialog).queryByRole('button', { name: 'RBC Royal Bank' })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Wealthsimple' }));
    expect(within(dialog).getByTestId('plan-plaid-investments')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: '← Choose something else' }));
    expect(within(dialog).getByRole('searchbox')).toHaveValue('wealth');
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Questrade' }));
    expect(within(dialog).getByTestId('questrade-panel')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: '← Choose something else' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Zerodha' }));
    expect(within(dialog).getByRole('button', { name: 'Continue to Zerodha' })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: '← Choose something else' }));
    fireEvent.click(within(dialog).getByRole('button', { name: /Not listed/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'A bank account or card' }));
    expect(within(dialog).getByTestId('plan-plaid-spending')).toBeInTheDocument();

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
