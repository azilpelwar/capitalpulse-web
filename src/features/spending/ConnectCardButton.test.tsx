import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PlaidLinkOptions } from 'react-plaid-link';

const createSpendingLinkToken = vi.fn();
const exchangeSpendingPublicToken = vi.fn();
const open = vi.fn();
let lastConfig: PlaidLinkOptions | null = null;

vi.mock('react-plaid-link', () => ({
  usePlaidLink: (config: PlaidLinkOptions) => {
    lastConfig = config;
    return { open, ready: Boolean(config.token), exit: vi.fn(), error: null, submit: vi.fn() };
  },
}));

vi.mock('@/services/spending', () => ({
  spendingService: {
    createSpendingLinkToken: (...a: unknown[]) => createSpendingLinkToken(...a),
    exchangeSpendingPublicToken: (...a: unknown[]) => exchangeSpendingPublicToken(...a),
  },
}));

import { ConnectCardButton } from '@/features/spending/ConnectCardButton';

describe('ConnectCardButton', () => {
  afterEach(() => {
    vi.clearAllMocks();
    lastConfig = null;
  });

  it('fetches a spending link token on click, opens Link, and exchanges the public token', async () => {
    createSpendingLinkToken.mockResolvedValue({ link_token: 'link-sandbox-example', expiration: '2026-12-15T00:00:00Z' });
    exchangeSpendingPublicToken.mockResolvedValue({ success: true });
    const onConnected = vi.fn();

    render(<ConnectCardButton onConnected={onConnected} />);
    expect(createSpendingLinkToken).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Connect a card/ }));
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(lastConfig?.token).toBe('link-sandbox-example');

    await act(async () => {
      await lastConfig?.onSuccess('public-sandbox-example', {} as never);
    });
    expect(exchangeSpendingPublicToken).toHaveBeenCalledWith('public-sandbox-example');
    expect(onConnected).toHaveBeenCalled();
  });

  it('tells the parent when Plaid closes without a connection', async () => {
    createSpendingLinkToken.mockResolvedValue({ link_token: 'link-sandbox-example', expiration: '2026-12-15T00:00:00Z' });
    const onNotConnected = vi.fn();
    render(<ConnectCardButton onConnected={vi.fn()} onNotConnected={onNotConnected} />);
    fireEvent.click(screen.getByRole('button', { name: /Connect a card/ }));
    await waitFor(() => expect(open).toHaveBeenCalled());
    act(() => lastConfig?.onExit?.(null, {} as never));
    expect(onNotConnected).toHaveBeenLastCalledWith(false);
    act(() => lastConfig?.onExit?.({ error_code: 'INSTITUTION_ERROR' } as never, {} as never));
    expect(onNotConnected).toHaveBeenLastCalledWith(true);
  });

  it('shows a friendly error when the link token fails', async () => {
    createSpendingLinkToken.mockRejectedValue(new Error('Network error: https://internal.example'));
    render(<ConnectCardButton onConnected={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Connect a card/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't start the card connection");
    expect(screen.queryByText(/internal\.example/)).not.toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();
  });
});
