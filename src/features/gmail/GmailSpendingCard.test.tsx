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
    const { container } = render(<GmailSpendingCard refreshTrigger={0} onReconnect={vi.fn()} />);
    await waitFor(() => expect(getGmailStatus).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('shows banks, progress, and checks now', async () => {
    getGmailStatus.mockResolvedValue(connected);
    syncGmail.mockResolvedValue({ fetched: 3, parsed: 2, unmatched: 1, backfill: 'running' });
    render(<GmailSpendingCard refreshTrigger={0} onReconnect={vi.fn()} />);
    expect(await screen.findByText('RBC Royal Bank')).toBeInTheDocument();
    expect(screen.getByText('5 min ago')).toBeInTheDocument();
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
      count: 2,
      latestAt: null,
      suggestion: 'ignore' as const,
    };
    const other = { ...notice, subjectKey: 'something new', sample: 'Something new', count: 1, suggestion: 'check' as const };
    getGmailReview.mockResolvedValue({ total: 3, groups: [notice, other] });
    ignoreGmailReviewGroup.mockResolvedValue(2);
    render(<GmailSpendingCard refreshTrigger={0} onReconnect={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /2 email\(s\) we couldn't read/ }));
    const list = await screen.findByRole('list', { name: 'Emails to review' });
    expect(within(list).getByText(/2 email\(s\) · Example Bank · looks like a notice/)).toBeInTheDocument();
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
    render(<GmailSpendingCard refreshTrigger={0} onReconnect={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /2 email\(s\) we couldn't read/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss these 1 email(s)' }));
    await waitFor(() => expect(ignoreGmailReviewGroup).toHaveBeenCalledWith(group, false));
    await waitFor(() => expect(screen.getByText('Nothing to review.')).toBeInTheDocument());
  });

  it('disconnects, deleting Gmail data only when asked', async () => {
    getGmailStatus.mockResolvedValue(connected);
    disconnectGmail.mockResolvedValue(undefined);
    const { container } = render(<GmailSpendingCard refreshTrigger={0} onReconnect={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /Disconnect/ }));
    fireEvent.click(screen.getByLabelText(/Also delete the transactions/));
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(disconnectGmail).toHaveBeenCalledWith(true));
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('offers reconnect when Google access expired', async () => {
    getGmailStatus.mockResolvedValue({ ...connected, status: 'reconnect' });
    const onReconnect = vi.fn();
    render(<GmailSpendingCard refreshTrigger={0} onReconnect={onReconnect} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Reconnect Gmail' }));
    expect(onReconnect).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Check now/ })).toBeDisabled();
  });
});
