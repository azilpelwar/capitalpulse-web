import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FIXED_NOW } from '@/features/spending/testFixtures';

const listWidgetTokens = vi.fn();
const createWidgetToken = vi.fn();
const revokeWidgetToken = vi.fn();

vi.mock('@/services/spending', () => ({
  spendingService: {
    listWidgetTokens: (...a: unknown[]) => listWidgetTokens(...a),
    createWidgetToken: (...a: unknown[]) => createWidgetToken(...a),
    revokeWidgetToken: (...a: unknown[]) => revokeWidgetToken(...a),
  },
}));

import { WidgetLinksPanel } from '@/features/spending/WidgetLinksPanel';

const existing = [
  { id: 'w1', label: 'Fridge tablet', createdAt: '2026-12-01T00:00:00Z', lastUsedAt: '2026-12-14T14:50:00Z' },
  { id: 'w2', label: 'Phone', createdAt: '2026-12-02T00:00:00Z', lastUsedAt: null },
];

describe('WidgetLinksPanel', () => {
  beforeEach(() => {
    listWidgetTokens.mockResolvedValue({ tokens: existing });
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('lists links with last used', async () => {
    render(<WidgetLinksPanel now={FIXED_NOW} />);
    expect(await screen.findByText('last used 10 min ago', { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/never used/)).toBeInTheDocument();
  });

  it('says when display links are switched off and does not offer a new link', async () => {
    listWidgetTokens.mockResolvedValue({ enabled: false, tokens: existing });
    render(<WidgetLinksPanel now={FIXED_NOW} />);
    expect(await screen.findByRole('status')).toHaveTextContent(/switched off/);
    expect(screen.getByRole('button', { name: 'Create link' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Revoke Phone' })).toBeEnabled();
  });

  it('shows no switched-off note when the server does not say', async () => {
    render(<WidgetLinksPanel now={FIXED_NOW} />);
    await screen.findByText('Phone');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create link' })).toBeEnabled();
  });

  it('creates a link and shows the kiosk URL once with a copy button', async () => {
    createWidgetToken.mockResolvedValue({ id: 'w3', token: 'tok_example', label: 'Kitchen', createdAt: '2026-12-14T15:00:00Z' });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    render(<WidgetLinksPanel now={FIXED_NOW} />);
    await screen.findByText('Phone');
    fireEvent.change(screen.getByLabelText('Link name'), { target: { value: 'Kitchen' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create link' }));

    await waitFor(() => expect(createWidgetToken).toHaveBeenCalledWith('Kitchen'));
    const url = `${window.location.origin}/kiosk#t=tok_example`;
    expect(await screen.findByLabelText('Kiosk link')).toHaveValue(url);
    expect(screen.getByTestId('new-widget-link')).toHaveTextContent(/shown once/);

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(url));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /hide the link/ }));
    expect(screen.queryByLabelText('Kiosk link')).not.toBeInTheDocument();
  });

  it('revokes a link after confirming', async () => {
    revokeWidgetToken.mockResolvedValue({ revoked: true });
    render(<WidgetLinksPanel now={FIXED_NOW} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke Phone' }));
    expect(revokeWidgetToken).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm revoke' }));
    await waitFor(() => expect(revokeWidgetToken).toHaveBeenCalledWith('w2'));
    expect(listWidgetTokens).toHaveBeenCalledTimes(2);
  });
});
