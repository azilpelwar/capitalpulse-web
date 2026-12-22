import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { gmailStatus } from './testFixtures';

const getGmailStatus = vi.fn();
const syncGmail = vi.fn();
const getGmailReview = vi.fn();
const ignoreGmailReviewGroup = vi.fn();
const confirmGmailReviewGroup = vi.fn();
const disconnectGmail = vi.fn();
const updateGmailBanks = vi.fn();
const getGmailReviewPreview = vi.fn();
const mapGmailReview = vi.fn();
const findGmailSenders = vi.fn();

vi.mock('@/services/gmail', () => ({
  gmailService: {
    getGmailStatus: (...a: unknown[]) => getGmailStatus(...a),
    syncGmail: (...a: unknown[]) => syncGmail(...a),
    getGmailReview: (...a: unknown[]) => getGmailReview(...a),
    ignoreGmailReviewGroup: (...a: unknown[]) => ignoreGmailReviewGroup(...a),
    confirmGmailReviewGroup: (...a: unknown[]) => confirmGmailReviewGroup(...a),
    disconnectGmail: (...a: unknown[]) => disconnectGmail(...a),
    updateGmailBanks: (...a: unknown[]) => updateGmailBanks(...a),
    getGmailReviewPreview: (...a: unknown[]) => getGmailReviewPreview(...a),
    mapGmailReview: (...a: unknown[]) => mapGmailReview(...a),
    findGmailSenders: (...a: unknown[]) => findGmailSenders(...a),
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

  it('maps a new layout once from review and reads the group', async () => {
    getGmailStatus.mockResolvedValue(connected);
    const group = {
      sender: 'alerts@newbank.example',
      subjectKey: 'card spend alert',
      bankId: null,
      bankName: null,
      sample: 'Card spend alert',
      count: 2,
      latestAt: null,
      latestId: '18aa0000n1',
      suggestion: 'check' as const,
    };
    getGmailReview.mockResolvedValue({ total: 2, groups: [group] });
    getGmailReviewPreview.mockResolvedValue({
      id: '18aa0000n1',
      subject: 'Card spend alert',
      sender: 'alerts@newbank.example',
      receivedAt: null,
      text: 'Your credit card XX1234 was charged CAD 12.50 at TEST SHOP on 2026-12-01.',
      candidates: {
        amounts: [{ id: 'amount-0', kind: 'amount', index: 0, raw: 'CAD 12.50', context: 'was charged', nth: 0, value: 12.5, currency: 'CAD' }],
        dates: [{ id: 'date-0', kind: 'date', index: 0, raw: '2026-12-01', context: 'test shop on', nth: 0, value: '2026-12-01' }],
        cards: [{ id: 'card-0', kind: 'card', index: 0, raw: 'XX1234', context: 'credit card', nth: 0, value: '1234' }],
        merchants: [{ id: 'merchant-0', kind: 'merchant', index: 0, raw: 'TEST SHOP', context: 'at', nth: 0, value: 'TEST SHOP' }],
        direction: 'debit',
      },
    });
    mapGmailReview.mockResolvedValue({ parsed: 2, remaining: 0 });
    renderCard();
    await openRow();
    fireEvent.click(await screen.findByRole('button', { name: /2 email\(s\) we couldn't read/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Read emails like Card spend alert' }));
    expect(await screen.findByLabelText('Email text')).toHaveTextContent('TEST SHOP');
    fireEvent.click(screen.getByRole('button', { name: 'Save and read these emails' }));
    await waitFor(() =>
      expect(mapGmailReview).toHaveBeenCalledWith('18aa0000n1', {
        amount: 'amount-0',
        date: 'date-0',
        card: 'card-0',
        merchant: 'merchant-0',
        direction: 'debit',
        accountType: 'credit_card',
        kind: 'purchase',
      }),
    );
    expect(await screen.findByText(/Read 2 email\(s\) as transactions/)).toBeInTheDocument();
  });

  it('finds the alert sender in Gmail for a bank with no known sender', async () => {
    getGmailStatus.mockResolvedValue({ ...connected, banks: ['rbc', 'td'], needsSender: ['td'], bankSenders: {} });
    findGmailSenders.mockResolvedValue([
      { address: 'alerts@td.example', count: 4, latestSubject: 'TD Alert: purchase', latestAt: null, looksLikeAlerts: true, selected: false },
      { address: 'offers@td.example', count: 9, latestSubject: 'Offer', latestAt: null, looksLikeAlerts: false, selected: false },
    ]);
    updateGmailBanks.mockResolvedValue({ ...connected, banks: ['rbc', 'td'], needsSender: [], bankSenders: { td: ['alerts@td.example'] } });
    renderCard();
    await openRow();
    fireEvent.click(await screen.findByRole('button', { name: 'Find TD alerts in Gmail' }));
    await waitFor(() => expect(findGmailSenders).toHaveBeenCalledWith('td'));
    // The alert-like sender is ticked, the marketing one is not.
    expect(await screen.findByRole('checkbox', { name: /alerts@td\.example/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /offers@td\.example/ })).not.toBeChecked();
    fireEvent.change(screen.getByLabelText('Search words'), { target: { value: 'td bank' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(findGmailSenders).toHaveBeenCalledWith('td', 'td bank'));
    fireEvent.click(await screen.findByRole('button', { name: /Use 1 sender\(s\) for TD/ }));
    await waitFor(() =>
      expect(updateGmailBanks).toHaveBeenCalledWith({
        banks: ['rbc', 'td'],
        extraSenders: [],
        bankSenders: { td: ['alerts@td.example'] },
      }),
    );
    expect(await screen.findByText(/TD alert emails are read from the next check/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Find TD alerts in Gmail' })).not.toBeInTheDocument();
  });

  it('holds alerts from Spam until the user says they are real', async () => {
    getGmailStatus.mockResolvedValue(connected);
    const group = {
      sender: 'alerts@bank.example',
      subjectKey: 'you made a purchase.',
      bankId: 'rbc',
      bankName: 'RBC Royal Bank',
      sample: 'You made a purchase.',
      count: 1,
      latestAt: null,
      latestId: '18cc0000s1',
      suggestion: 'check' as const,
      held: 'spam' as const,
    };
    getGmailReview.mockResolvedValue({ total: 1, groups: [group] });
    confirmGmailReviewGroup.mockResolvedValue({ counted: 1, needsMapping: 0, remaining: 0 });
    renderCard();
    await openRow();
    fireEvent.click(await screen.findByRole('button', { name: /2 email\(s\) we couldn't read/ }));
    expect(await screen.findByText(/Found in Spam: not counted until you confirm/)).toBeInTheDocument();
    // No mapping offered for a held group: it already reads fine.
    expect(screen.queryByRole('button', { name: /^Read emails like/ })).not.toBeInTheDocument();
    getGmailReview.mockResolvedValue({ total: 0, groups: [] });
    fireEvent.click(screen.getByRole('button', { name: 'These are real: count emails like You made a purchase.' }));
    await waitFor(() => expect(confirmGmailReviewGroup).toHaveBeenCalledWith({ ...group, held: 'spam' }));
    expect(await screen.findByText('Counted 1 email(s).')).toBeInTheDocument();
  });

  it('warns when a bank alert layout seems to have changed', async () => {
    getGmailStatus.mockResolvedValue({
      ...connected,
      drift: [{ bankId: 'rbc', bankName: 'RBC', sender: 'alerts@rbc.example', unmatchedRecent: 4, lastParsedAt: null }],
    });
    renderCard();
    await openRow();
    expect(await screen.findByText(/RBC alerts may have changed format: 4 recent email\(s\)/)).toBeInTheDocument();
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
