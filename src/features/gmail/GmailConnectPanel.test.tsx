import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ApiError } from '@/lib/api/errors';
import { gmailStatus } from './testFixtures';

const getGmailStatus = vi.fn();
const getGmailAuthUrl = vi.fn();

vi.mock('@/services/gmail', () => ({
  gmailService: {
    getGmailStatus: (...a: unknown[]) => getGmailStatus(...a),
    getGmailAuthUrl: (...a: unknown[]) => getGmailAuthUrl(...a),
  },
}));

import { GmailConnectPanel } from './GmailConnectPanel';

describe('GmailConnectPanel', () => {
  afterEach(() => vi.clearAllMocks());

  it('asks which banks, then sends only that selection to Google', async () => {
    getGmailStatus.mockResolvedValue(gmailStatus());
    getGmailAuthUrl.mockRejectedValue(
      new ApiError('x', { status: 503, body: { error: { message: 'internal detail' } } }),
    );
    render(<GmailConnectPanel onBack={vi.fn()} />);

    const go = await screen.findByRole('button', { name: /Continue to Google/ });
    expect(go).toBeDisabled();
    // A bank with no known sender is offered too; its sender is found after connecting.
    expect(screen.getByText('TD').parentElement).toHaveTextContent('(find sender)');
    expect(screen.getByText('HDFC Bank')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/RBC Royal Bank/));
    fireEvent.change(screen.getByLabelText(/alert sender address/), { target: { value: 'Alerts@Example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('alerts@example.com')).toBeInTheDocument();

    fireEvent.click(go);
    await waitFor(() =>
      expect(getGmailAuthUrl).toHaveBeenCalledWith({ banks: ['rbc'], extraSenders: ['alerts@example.com'] }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't start the Gmail connection");
    expect(screen.queryByText(/internal detail/)).not.toBeInTheDocument();
  });

  it('rejects a sender that is not an email address', async () => {
    getGmailStatus.mockResolvedValue(gmailStatus());
    render(<GmailConnectPanel onBack={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText(/alert sender address/), { target: { value: 'not an email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the address your bank sends alerts from');
  });

  it('says so when Gmail connections are turned off', async () => {
    getGmailStatus.mockResolvedValue(gmailStatus({ enabled: false }));
    render(<GmailConnectPanel onBack={vi.fn()} />);
    expect(await screen.findByTestId('gmail-disabled')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Continue to Google/ })).not.toBeInTheDocument();
  });
});
