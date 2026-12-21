import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { gmailStatus } from './testFixtures';

const getGmailStatus = vi.fn();
const syncGmail = vi.fn();
const getGmailReview = vi.fn();
const ignoreGmailReviewGroup = vi.fn();
const disconnectGmail = vi.fn();
const updateGmailBanks = vi.fn();

vi.mock('@/services/gmail', () => ({
  gmailService: {
    getGmailStatus: (...a: unknown[]) => getGmailStatus(...a),
    syncGmail: (...a: unknown[]) => syncGmail(...a),
    getGmailReview: (...a: unknown[]) => getGmailReview(...a),
    ignoreGmailReviewGroup: (...a: unknown[]) => ignoreGmailReviewGroup(...a),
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

  it('groups emails to review and ignores a group for good', async () => {
    getGmailStatus.mockResolvedValue(connected);
    const notice = {
      sender: 'alerts@example.com',
      subjectKey: 'scheduled maintenance intimation',
      bankId: 'rbc',
      bankName: 'Example Bank',
      sample: 'Scheduled maintenance intimation',
      latestId: '18abc',
      count: 2,
      latestAt: null,
      suggestion: 'ignore' as const,
    };
    const other = { ...notice, subjectKey: 'something new', sample: 'Something new', count: 1, suggestion: 'check' as const };
    getGmailReview.mockResolvedValue({ total: 3, groups: [notice, other] });
    ignoreGmailReviewGroup.mockResolvedValue(2);
    renderCard();
    await openRow();
    fireEvent.click(await screen.findByRole('button', { name: /2 email\(s\) we couldn't read/ }));
    const list = await screen.findByRole('list', { name: 'Emails to review' });
    expect(within(list).getByText(/2 email\(s\) · Example Bank · looks like a notice/)).toBeInTheDocument();
    const open = within(list).getByRole('link', { name: /Open the newest Scheduled maintenance intimation in Gmail/ });
    expect(open).toHaveAttribute('href', 'https://mail.google.com/mail/?authuser=someone%40example.test#all/18abc');
    expect(open).toHaveAttribute('target', '_blank');
    fireEvent.click(within(list).getByRole('button', { name: /Always ignore emails like Scheduled maintenance/ }));
    await waitFor(() => expect(ignoreGmailReviewGroup).toHaveBeenCalledWith(notice, true));
    expect(await screen.findByRole('status')).toHaveTextContent('Ignored 2 email(s). Future emails like these will be skipped.');
    expect(screen.queryByText('Scheduled maintenance intimation')).not.toBeInTheDocument();
    expect(screen.getByText('Something new')).toBeInTheDocument();
  });

  it('dismisses a group once without saving a rule', async () => {
    getGmailStatus.mockResolvedValue(connected);
    const group = {
      sender: 'alerts@example.com',
      subjectKey: 'something new',
      bankId: null,
      bankName: null,
      sample: 'Something new',
      count: 1,
      latestAt: null,
      suggestion: 'check' as const,
    };
    getGmailReview.mockResolvedValue({ total: 1, groups: [group] });
    ignoreGmailReviewGroup.mockResolvedValue(1);
    renderCard();
    await openRow();
    fireEvent.click(await screen.findByRole('button', { name: /2 email\(s\) we couldn't read/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss these 1 email(s)' }));
    await waitFor(() => expect(ignoreGmailReviewGroup).toHaveBeenCalledWith(group, false));
    await waitFor(() => expect(screen.getByText('Nothing to review.')).toBeInTheDocument());
  });

  it('disconnects, deleting Gmail data only when asked', async () => {
    getGmailStatus.mockResolvedValue(connected);
    disconnectGmail.mockResolvedValue(undefined);
    renderCard();
    await openRow();
    fireEvent.click(await screen.findByRole('button', { name: /Disconnect/ }));
    fireEvent.click(screen.getByLabelText(/Also delete the transactions/));
    getGmailStatus.mockResolvedValue(
      gmailStatus({ connected: false, disconnected: { email: 'someone@example.test', at: '2026-12-21T10:00:00Z' } }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(disconnectGmail).toHaveBeenCalledWith(true));
    // The row stays, marked Disconnected, with a way back.
    expect(await screen.findByText('Disconnected')).toBeInTheDocument();
    // Still open from before, so the way back is right there.
    expect(screen.getByRole('button', { name: 'Bank alert emails' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Connect Gmail again/ })).toBeInTheDocument();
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
