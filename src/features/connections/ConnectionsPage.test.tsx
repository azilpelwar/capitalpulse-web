import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const getBrokerStatus = vi.fn();
const getPlaidInstitutions = vi.fn();
const syncSpendingTransactions = vi.fn();
const syncAllPlaidHoldings = vi.fn();

vi.mock('@/services/broker', () => ({
  brokerService: {
    getBrokerStatus: (...a: unknown[]) => getBrokerStatus(...a),
    getPlaidInstitutions: (...a: unknown[]) => getPlaidInstitutions(...a),
    syncPlaidHoldings: vi.fn(),
    syncAllPlaidHoldings: (...a: unknown[]) => syncAllPlaidHoldings(...a),
    disconnectPlaidInstitution: vi.fn(),
    initiateKiteAuth: vi.fn(),
    createPlaidLinkToken: vi.fn().mockResolvedValue({ link_token: 'link-sandbox-inv' }),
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
vi.mock('@/services/institutions', async () => {
  const { TEST_INSTITUTIONS } = await import('@/features/connections/testCatalog');
  return { institutionsService: { getInstitutions: vi.fn(async () => TEST_INSTITUTIONS) } };
});
vi.mock('@/services/gmail', () => ({
  gmailService: {
    getGmailStatus: (...a: unknown[]) => getGmailStatus(...a),
    listSpendingAccounts: vi.fn().mockResolvedValue([]),
    listCsvMappings: vi.fn().mockResolvedValue([]),
  },
}));

const listImports = vi.fn();
vi.mock('@/services/statementImports', () => ({
  statementImportService: {
    listImports: (...a: unknown[]) => listImports(...a),
    listAccountKinds: vi.fn().mockResolvedValue([]),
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

vi.mock('@/services/cas', () => ({
  casService: { getCasStatus: vi.fn().mockRejectedValue(new Error('off')) },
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

  async function rbcAfterPlaidFails() {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt('/connections?add=1');
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'RBC Royal Bank' }));
    // Plaid first: no fallback until Plaid fails.
    expect(within(dialog).queryByTestId('alert-steps')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /Connect/ }));
    await waitFor(() => expect(plaidConfig?.onExit).toBeDefined());
    act(() => plaidConfig?.onExit?.({ error_code: 'INSTITUTION_ERROR' }, {}));
    expect(await within(dialog).findByTestId('plaid-fallback')).toHaveTextContent("Plaid couldn't connect RBC Royal Bank.");
    return dialog;
  }

  it('RBC: Plaid first; after it fails, statements, alert emails and iPhone taps with RBC preselected', async () => {
    const dialog = await rbcAfterPlaidFails();
    const steps = within(dialog).getByTestId('alert-steps');
    expect(steps).toHaveTextContent('Import past transactions');
    expect(steps).toHaveTextContent('Keep up with alert emails');
    expect(steps).toHaveTextContent('Apple Pay taps on iPhone');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Set up Gmail' }));
    expect(await within(dialog).findByText('Which banks should we look for?')).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: /RBC Royal Bank/ })).toBeChecked();
  });

  it('RBC: Import statements opens the importer on adding files, with where to get an RBC file', async () => {
    const dialog = await rbcAfterPlaidFails();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Import statements' }));
    expect(await screen.findByTestId('download-steps')).toHaveTextContent('Where to get a file from RBC Royal Bank');
    expect(screen.getByText('Drop statements here, or choose files')).toBeInTheDocument();
  });

  it('closing Plaid without connecting also offers the other options', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt('/connections?add=1');
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'MBNA' }));
    expect(within(dialog).queryByTestId('plaid-fallback')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /Connect/ }));
    await waitFor(() => expect(plaidConfig?.onExit).toBeDefined());
    act(() => plaidConfig?.onExit?.(null, {}));
    expect(await within(dialog).findByTestId('plaid-fallback')).toHaveTextContent("Didn't find MBNA in Plaid?");
  });

  it('Questrade: Plaid first, then its own API if Plaid fails', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt('/connections?add=1');
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Questrade' }));
    expect(within(dialog).getByTestId('plan-plaid-investments')).toBeInTheDocument();
    expect(within(dialog).queryByTestId('questrade-panel')).not.toBeInTheDocument();
    plaidConfig = null;
    fireEvent.click(within(dialog).getByRole('button', { name: /Connect Questrade/ }));
    await waitFor(() => expect(plaidConfig?.onExit).toBeDefined());
    act(() => plaidConfig?.onExit?.({ error_code: 'INTERNAL_SERVER_ERROR' }, {}));
    expect(await within(dialog).findByTestId('questrade-panel')).toBeInTheDocument();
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
    fireEvent.click(screen.getByRole('button', { name: 'Import statements' }));
    expect(await screen.findByRole('heading', { name: 'Import statements' })).toBeInTheDocument();
    expect(screen.queryByTestId('imported-statements')).not.toBeInTheDocument();
  });

  it('lists imported statements under Spending once there are some', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    listImports.mockResolvedValue({
      imports: [{ id: 'imp-1', status: 'applied', createdAt: '2026-05-20T10:00:00Z', appliedAt: '2026-05-20T10:05:00Z', files: ['jan.pdf'], added: 40, known: 0, accounts: 1, questions: 0 }],
      coverage: [],
    });
    renderAt();
    const section = await screen.findByTestId('imported-statements');
    expect(within(section).getByRole('heading', { name: 'Imported statements' })).toBeInTheDocument();
    expect(section).toHaveTextContent('40 transactions added');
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
    // One compact row per link; accounts and actions open on click.
    // The accounts cell is now the count followed by the account names.
    expect(within(spending).getByTitle(/MBNA Mastercard/).textContent).toMatch(/^2 /);
    expect(within(spending).queryByText('MBNA Mastercard (credit card)')).not.toBeInTheDocument();
    const mbna = within(spending).getByRole('button', { name: 'MBNA' });
    expect(mbna).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(mbna);
    expect(mbna).toHaveAttribute('aria-expanded', 'true');
    expect(within(spending).getByText('MBNA Mastercard (credit card)')).toBeInTheDocument();
    expect(within(spending).getByText('Everyday (chequing)')).toBeInTheDocument();
    // Card links have no holdings to sync.
    expect(within(spending).queryByRole('button', { name: /^Sync$/ })).not.toBeInTheDocument();
    expect(within(spending).getByRole('button', { name: /Disconnect/ })).toBeInTheDocument();
    // Clicking anywhere on the row closes it again.
    fireEvent.click(within(spending).getByTestId('plaid-row-2'));
    expect(within(spending).queryByText('MBNA Mastercard (credit card)')).not.toBeInTheDocument();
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
    expect(within(dialog).getByTestId('plan-plaid-investments')).toBeInTheDocument();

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

  it('shows institution logos in Add connection, a letter where there is none', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt('/connections?add=1');
    const dialog = await screen.findByRole('dialog');
    const rbc = within(dialog).getByRole('button', { name: 'RBC Royal Bank' });
    expect(rbc.querySelector('img')).toHaveAttribute('src', 'https://logos.example.test/logos/inst-rbc-abc.png');
    const td = within(dialog).getByRole('button', { name: 'TD Canada Trust' });
    expect(td.querySelector('img')).toBeNull();
    expect(td).toHaveTextContent('T');
  });

  it('opens the dialog from ?add=1', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt('/connections?add=1');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('hides connections that were never added and shows the section hint instead', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt();
    const investments = screen.getByTestId('bucket-investments');
    await waitFor(() => expect(getPlaidInstitutions).toHaveBeenCalled());
    await waitFor(() => expect(within(investments).queryByRole('status')).not.toBeInTheDocument());
    expect(within(investments).queryByTestId('kite-row')).not.toBeInTheDocument();
    expect(within(investments).queryByText('Zerodha')).not.toBeInTheDocument();
    expect(within(investments).getByTestId('connections-empty')).toHaveTextContent('No investment accounts yet');
    expect(within(screen.getByTestId('bucket-spending')).getByTestId('connections-empty')).toHaveTextContent(
      'No banks or cards yet',
    );
  });

  it('keeps a Zerodha row after it was disconnected, with Reconnect', async () => {
    getBrokerStatus.mockResolvedValue({
      brokers: { kite: { connected: false, disconnectedAt: '2026-12-01T10:00:00Z', userName: 'AZ' } },
    });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
    renderAt();
    const investments = screen.getByTestId('bucket-investments');
    const row = await within(investments).findByTestId('kite-row');
    expect(within(row).getByText('Disconnected')).toBeInTheDocument();
    fireEvent.click(within(row).getByRole('button', { name: 'Zerodha' }));
    expect(within(investments).getByRole('button', { name: /Reconnect Kite/ })).toBeInTheDocument();
  });

  it('keeps disconnected Plaid links as Disconnected rows in their section', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({
      institutions: [],
      disconnected: [
        { ref: 'spending:ins_old', institution_name: 'Old Card', purpose: 'spending', disconnected_at: '2026-12-01T00:00:00Z' },
      ],
    });
    renderAt();
    const spending = screen.getByTestId('bucket-spending');
    const row = await within(spending).findByTestId('plaid-disconnected-spending:ins_old');
    expect(within(row).getByText('Disconnected')).toBeInTheDocument();
    expect(within(screen.getByTestId('bucket-investments')).queryByText('Old Card')).not.toBeInTheDocument();
    fireEvent.click(within(row).getByRole('button', { name: 'Old Card' }));
    fireEvent.click(within(spending).getByRole('button', { name: /Connect again/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('flags a Plaid link that needs sign-in and shows its last sync', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({
      institutions: [
        {
          item_id: '9',
          institution_name: 'Wealthsimple',
          purpose: 'investments',
          status: 'login_required',
          last_synced: new Date(Date.now() - 2 * 3600_000).toISOString(),
          accounts: [],
        },
      ],
    });
    renderAt();
    const investments = screen.getByTestId('bucket-investments');
    const row = await within(investments).findByTestId('plaid-row-9');
    expect(within(row).getByText('Sign-in needed')).toBeInTheDocument();
    expect(within(row).getByText('2 h ago')).toBeInTheDocument();
    // Opens by itself with what to do.
    expect(within(investments).getByText(/needs you to sign in again/)).toBeInTheDocument();
  });

  it('syncs all brokerage holdings from the Investments section', async () => {
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions });
    syncAllPlaidHoldings.mockResolvedValue({ success: true, holdings: [{}, {}, {}] });
    renderAt();
    fireEvent.click(screen.getByRole('button', { name: /Sync holdings/ }));
    expect(await screen.findByText('Synced 3 holding(s).')).toBeInTheDocument();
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
