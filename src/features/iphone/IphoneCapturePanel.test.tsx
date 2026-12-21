import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const listCaptureTokens = vi.fn();
const createCaptureToken = vi.fn();
const revokeCaptureToken = vi.fn();
const getCaptureReview = vi.fn();
const dismissCaptureReview = vi.fn();

vi.mock('@/services/capture', () => ({
  captureService: {
    listCaptureTokens: (...a: unknown[]) => listCaptureTokens(...a),
    createCaptureToken: (...a: unknown[]) => createCaptureToken(...a),
    revokeCaptureToken: (...a: unknown[]) => revokeCaptureToken(...a),
    getCaptureReview: (...a: unknown[]) => getCaptureReview(...a),
    dismissCaptureReview: (...a: unknown[]) => dismissCaptureReview(...a),
  },
}));

import { IphoneCapturePanel } from './IphoneCapturePanel';

describe('IphoneCapturePanel', () => {
  afterEach(() => vi.clearAllMocks());

  it('creates a token, shows it once with the Shortcut steps, and revokes after confirm', async () => {
    listCaptureTokens.mockResolvedValueOnce([]).mockResolvedValue([
      { id: 't1', label: 'My iPhone', createdAt: '2026-12-20T00:00:00Z', lastUsedAt: null },
    ]);
    getCaptureReview.mockResolvedValue([]);
    createCaptureToken.mockResolvedValue({ id: 't1', token: 'tok_example_123', label: 'My iPhone', createdAt: null });
    revokeCaptureToken.mockResolvedValue(undefined);
    render(<IphoneCapturePanel now={Date.parse('2026-12-21T00:00:00Z')} />);

    expect(await screen.findByText('No phone tokens yet.')).toBeInTheDocument();
    expect(screen.getByLabelText('Shortcut setup steps')).toHaveTextContent('Run Immediately');
    expect((screen.getByLabelText('Capture URL') as HTMLInputElement).value).toMatch(/\/spending\/capture$/);

    fireEvent.click(screen.getByRole('button', { name: 'Create phone token' }));
    expect(await screen.findByTestId('new-capture-token')).toBeInTheDocument();
    expect(screen.getByLabelText('Phone token')).toHaveValue('tok_example_123');
    expect(createCaptureToken).toHaveBeenCalledWith('My iPhone');

    fireEvent.click(await screen.findByRole('button', { name: 'Revoke My iPhone' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm revoke' }));
    await waitFor(() => expect(revokeCaptureToken).toHaveBeenCalledWith('t1'));
    await waitFor(() => expect(screen.queryByTestId('new-capture-token')).not.toBeInTheDocument());
  });

  it('lists unread texts and dismisses them', async () => {
    listCaptureTokens.mockResolvedValue([]);
    getCaptureReview.mockResolvedValue([{ id: 'r1', kind: 'sms', text: 'Your statement is ready.', receivedAt: null }]);
    dismissCaptureReview.mockResolvedValue(undefined);
    render(<IphoneCapturePanel />);
    expect(await screen.findByTestId('capture-review')).toHaveTextContent('Your statement is ready.');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(screen.queryByTestId('capture-review')).not.toBeInTheDocument());
    expect(dismissCaptureReview).toHaveBeenCalledWith('r1');
  });
});
