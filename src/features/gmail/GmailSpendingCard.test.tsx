import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { gmailStatus } from './testFixtures';

const getGmailStatus = vi.fn();
const syncGmail = vi.fn();
const getGmailReview = vi.fn();
const dismissGmailReview = vi.fn();
const disconnectGmail = vi.fn();
const updateGmailBanks = vi.fn();

vi.mock('@/services/gmail', () => ({
  gmailService: {
    getGmailStatus: (...a: unknown[]) => getGmailStatus(...a),
    syncGmail: (...a: unknown[]) => syncGmail(...a),
    getGmailReview: (...a: unknown[]) => getGmailReview(...a),
    dismissGmailReview: (...a: unknown[]) => dismissGmailReview(...a),
    disconnectGmail: (...a: unknown[]) => disconnectGmail(...a),
    updateGmailBanks: (...a: unknown[]) => updateGmailBanks(...a),
  },
}));

import { GmailSpendingCard } from './GmailSpendingCard';
import { ConnectionTable } from '@/features/connections/ConnectionTable';

function renderCard() {
  return render(
    <ConnectionTable label="Spending connections">
      <GmailSpendingCard refreshTrigger={0} onReconnect={vi.fn()} />
    </ConnectionTable>,
  );
}

/** The card is one table row; its details open on click. */
async function openRow() {
  fireEvent.click(await screen.findByRole('button', { name: 'Bank alert emails' }));
}

const connected = gmailStatus({
  connected: true,
  email: 'someone@example.test',
  status: 'active',
  banks: ['rbc'],
  lastSyncAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  backfill: { status: 'running', processed: 120 },
  counts: { parsed: 14, unmatched: 2, ignored: 30 },
});

describe('GmailSpendingCard', () => {
  afterEach(() => vi.clearAllMocks());

  it('renders nothing until Gmail is connected', async () => {
    getGmailStatus.mockResolvedValue(gmailStatus());
    renderCard();
    await waitFor(() => expect(getGmailStatus).toHaveBeenCalled());
    expect(screen.queryByTestId('gmail-card')).not.toBeInTheDocument();
  });

  it('shows banks, progress, and checks now', async () => {
    getGmailStatus.mockResolvedValue(connected);
    syncGmail.mockResolvedValue({ fetched: 3, parsed: 2, unmatched: 1, backfill: 'running' });
    renderCard();
    // Collapsed: one line with the bank count and last check.
    expect(await screen.findByText('1 bank')).toBeInTheDocument();
    expect(screen.getByText('5 min ago')).toBeInTheDocument();
    expect(screen.queryByText('RBC Royal Bank')).not.toBeInTheDocument();
    await openRow();
    expect(screen.getByText('RBC Royal Bank')).toBeInTheDocument();
    expect(screen.getByText(/120 so far/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Check now/ }));
    expect(await screen.findByRole('status')).toHaveTextContent('2 transaction(s) added, 1 to review');
  });

  it('lists emails to review and dismisses one', async () => {
    getGmailStatus.mockResolvedValue(connected);
    getGmailReview.mockResolvedValue([
      { id: 'm1', bankId: 'rbc', sender: 'alerts@example.com', subject: 'New alert type', receivedAt: null },
    ]);
    dismissGmailReview.mockResolvedValue(undefined);
    renderCard();
    await openRow();
    fireEvent.click(await screen.findByRole('button', { name: /2 email\(s\) we couldn't read/ }));
    const list = await screen.findByRole('list', { name: 'Emails to review' });
    fireEvent.click(within(list).getByRole('button', { name: /Dismiss New alert type/ }));
    await waitFor(() => expect(dismissGmailReview).toHaveBeenCalledWith('m1'));
    await waitFor(() => expect(screen.getByText('Nothing to review.')).toBeInTheDocument());
  });

  it('disconnects, deleting Gmail data only when asked', async () => {
    getGmailStatus.mockResolvedValue(connected);
    disconnectGmail.mockResolvedValue(undefined);
    renderCard();
    await openRow();
    fireEvent.click(await screen.findByRole('button', { name: /Disconnect/ }));
    fireEvent.click(screen.getByLabelText(/Also delete the transactions/));
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(disconnectGmail).toHaveBeenCalledWith(true));
    await waitFor(() => expect(screen.queryByTestId('gmail-card')).not.toBeInTheDocument());
  });

  it('offers reconnect when Google access expired', async () => {
    getGmailStatus.mockResolvedValue({ ...connected, status: 'reconnect' });
    const onReconnect = vi.fn();
    render(
      <ConnectionTable label="Spending connections">
        <GmailSpendingCard refreshTrigger={0} onReconnect={onReconnect} />
      </ConnectionTable>,
    );
    // Opens by itself and flags the row when it needs the user.
    expect(await screen.findByText('Reconnect needed')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Reconnect Gmail' }));
    expect(onReconnect).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Check now/ })).toBeDisabled();
  });
});
