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

  const TOKEN = 'A'.repeat(43);
  const SHORTCUT = 'https://www.icloud.com/shortcuts/abc123def456';

  it('gets a setup code, links the shared shortcut, waits for the first run, and removes after confirm', async () => {
    const unused = { id: 't1', label: 'My iPhone', createdAt: '2026-12-20T00:00:00Z', lastUsedAt: null };
    listCaptureTokens
      .mockResolvedValueOnce({ tokens: [], shortcutUrl: SHORTCUT })
      .mockResolvedValueOnce({ tokens: [unused], shortcutUrl: SHORTCUT })
      .mockResolvedValue({ tokens: [{ ...unused, lastUsedAt: '2026-12-20T23:59:00Z' }], shortcutUrl: SHORTCUT });
    getCaptureReview.mockResolvedValue([]);
    createCaptureToken.mockResolvedValue({ id: 't1', token: TOKEN, label: 'My iPhone', createdAt: null });
    revokeCaptureToken.mockResolvedValue(undefined);
    render(<IphoneCapturePanel now={Date.parse('2026-12-21T00:00:00Z')} pollMs={10} />);

    expect(await screen.findByText('No phones set up yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add shortcut' })).toHaveAttribute('href', SHORTCUT);
    expect(screen.getByLabelText('Setup steps')).toHaveTextContent('automation switch');
    // iOS 26 and older still make the Wallet automation by hand.
    expect(screen.getByTestId('older-ios-steps')).toHaveTextContent('Run Immediately');

    fireEvent.click(screen.getByRole('button', { name: 'Get setup code' }));
    expect(await screen.findByTestId('new-capture-token')).toBeInTheDocument();
    expect(screen.getByLabelText('Setup code')).toHaveTextContent(TOKEN);
    expect(createCaptureToken).toHaveBeenCalledWith('My iPhone');
    expect(screen.getByTestId('capture-waiting')).toBeInTheDocument();
    // The QR opens the phone page with the code in the #fragment.
    const qr = await screen.findByAltText('Scan with your iPhone camera to set up on the phone');
    expect(qr.getAttribute('src')).toMatch(/^data:image\/svg\+xml/);

    // The shortcut's first run flips step 4 to Connected.
    expect(await screen.findByTestId('capture-connected')).toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: 'Remove My iPhone' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm remove' }));
    await waitFor(() => expect(revokeCaptureToken).toHaveBeenCalledWith('t1'));
    await waitFor(() => expect(screen.queryByTestId('new-capture-token')).not.toBeInTheDocument());
  });

  it('without a shared shortcut link, opens the build-it-by-hand steps', async () => {
    listCaptureTokens.mockResolvedValue({ tokens: [], shortcutUrl: null });
    getCaptureReview.mockResolvedValue([]);
    render(<IphoneCapturePanel />);
    expect(await screen.findByTestId('no-shortcut-link')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Add shortcut' })).not.toBeInTheDocument();
    expect((screen.getByLabelText('Capture URL') as HTMLInputElement).value).toMatch(/\/spending\/capture$/);
    expect(screen.getByText('Build it by hand', { selector: 'summary' }).closest('details')).toHaveAttribute('open');
  });

  it('ignores a shortcut link that is not an iCloud Shortcut', async () => {
    listCaptureTokens.mockResolvedValue({ tokens: [], shortcutUrl: 'https://evil.example/x' });
    getCaptureReview.mockResolvedValue([]);
    render(<IphoneCapturePanel />);
    expect(await screen.findByTestId('no-shortcut-link')).toBeInTheDocument();
  });

  it('lists unread texts and dismisses them', async () => {
    listCaptureTokens.mockResolvedValue({ tokens: [], shortcutUrl: null });
    getCaptureReview.mockResolvedValue([{ id: 'r1', kind: 'sms', text: 'Your statement is ready.', receivedAt: null }]);
    dismissCaptureReview.mockResolvedValue(undefined);
    render(<IphoneCapturePanel />);
    expect(await screen.findByTestId('capture-review')).toHaveTextContent('Your statement is ready.');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(screen.queryByTestId('capture-review')).not.toBeInTheDocument());
    expect(dismissCaptureReview).toHaveBeenCalledWith('r1');
  });
});
