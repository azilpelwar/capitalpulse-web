import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { PlaidLinkOptions, PlaidLinkOptionsWithLinkToken } from 'react-plaid-link';

const exchangePlaidPublicToken = vi.fn();
const exchangeSpendingPublicToken = vi.fn();
const getBrokerStatus = vi.fn();
const getPlaidInstitutions = vi.fn();
const open = vi.fn();
let lastConfig: PlaidLinkOptionsWithLinkToken | null = null;

vi.mock('@/services/broker', () => ({
  brokerService: {
    getBrokerStatus: (...a: unknown[]) => getBrokerStatus(...a),
    getPlaidInstitutions: (...a: unknown[]) => getPlaidInstitutions(...a),
    exchangePlaidPublicToken: (...a: unknown[]) => exchangePlaidPublicToken(...a),
    syncPlaidHoldings: vi.fn(),
    syncAllPlaidHoldings: vi.fn(),
    disconnectPlaidInstitution: vi.fn(),
    initiateKiteAuth: vi.fn(),
    createPlaidLinkToken: vi.fn(),
  },
}));

vi.mock('@/services/spending', () => ({
  spendingService: {
    exchangeSpendingPublicToken: (...a: unknown[]) => exchangeSpendingPublicToken(...a),
    syncSpendingTransactions: vi.fn(),
    createSpendingLinkToken: vi.fn(),
  },
}));

vi.mock('react-plaid-link', () => ({
  usePlaidLink: (config: PlaidLinkOptions) => {
    lastConfig = config as PlaidLinkOptionsWithLinkToken;
    return { open, ready: Boolean(config.token), exit: vi.fn(), error: null, submit: vi.fn() };
  },
}));

import ConnectionsPage from '@/features/connections/ConnectionsPage';
import {
  PENDING_LINK_MAX_AGE_MS,
  loadPendingPlaidLink,
  savePendingPlaidLink,
} from '@/features/connections/plaidOAuth';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ConnectionsPage />
    </MemoryRouter>,
  );
}

const metadata = {} as Parameters<PlaidLinkOptions['onSuccess']>[1];

describe('plaidOAuth storage', () => {
  beforeEach(() => window.localStorage.clear());

  it('round-trips a pending link and drops stale ones', () => {
    savePendingPlaidLink('link-1', 'spending', 1_000);
    expect(loadPendingPlaidLink(1_000 + 60_000)).toMatchObject({ linkToken: 'link-1', purpose: 'spending' });
    expect(loadPendingPlaidLink(1_000 + PENDING_LINK_MAX_AGE_MS + 1)).toBeNull();
    expect(loadPendingPlaidLink(1_000)).toBeNull();
  });
});

describe('Plaid OAuth return on /connections', () => {
  beforeEach(() => {
    window.localStorage.clear();
    lastConfig = null;
    getBrokerStatus.mockResolvedValue({ brokers: {} });
    getPlaidInstitutions.mockResolvedValue({ institutions: [] });
  });
  afterEach(() => vi.clearAllMocks());

  it('reopens Link with the saved token and finishes a card link', async () => {
    savePendingPlaidLink('link-spend', 'spending');
    exchangeSpendingPublicToken.mockResolvedValue({ success: true });
    renderAt('/connections?oauth_state_id=abc-123');

    expect(screen.getByText('Finishing your bank connection…')).toBeInTheDocument();
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    expect(lastConfig?.token).toBe('link-spend');
    expect(lastConfig?.receivedRedirectUri).toContain('oauth_state_id=');

    await act(async () => {
      await lastConfig?.onSuccess('public-xyz', metadata);
    });
    expect(exchangeSpendingPublicToken).toHaveBeenCalledWith('public-xyz');
    expect(exchangePlaidPublicToken).not.toHaveBeenCalled();
    expect(await screen.findByText('Account connected.')).toBeInTheDocument();
    expect(screen.queryByText('Finishing your bank connection…')).not.toBeInTheDocument();
    expect(loadPendingPlaidLink()).toBeNull();
  });

  it('uses the investments exchange for an investment link', async () => {
    savePendingPlaidLink('link-inv', 'investments');
    exchangePlaidPublicToken.mockResolvedValue({ success: true });
    renderAt('/connections?oauth_state_id=abc-123');

    await waitFor(() => expect(open).toHaveBeenCalled());
    await act(async () => {
      await lastConfig?.onSuccess('public-inv', metadata);
    });
    expect(exchangePlaidPublicToken).toHaveBeenCalledWith('public-inv');
    expect(exchangeSpendingPublicToken).not.toHaveBeenCalled();
  });

  it('explains what happened when no link token was saved', async () => {
    renderAt('/connections?oauth_state_id=abc-123');
    expect(await screen.findByText(/lost the connection in progress/)).toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();
  });
});
