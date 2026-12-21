import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const getQuestradeStatus = vi.fn();
vi.mock('@/services/questrade', () => ({
  questradeService: {
    getQuestradeStatus: (...a: unknown[]) => getQuestradeStatus(...a),
    connectQuestrade: vi.fn(),
    syncQuestrade: vi.fn(),
    disconnectQuestrade: vi.fn(),
  },
}));

import { QuestradeCard } from './QuestradeCard';
import { ConnectionTable } from '@/features/connections/ConnectionTable';

function renderCard() {
  return render(
    <ConnectionTable label="Investments">
      <QuestradeCard />
    </ConnectionTable>,
  );
}

describe('QuestradeCard', () => {
  afterEach(() => vi.clearAllMocks());

  it('shows no row when Questrade was never connected', async () => {
    getQuestradeStatus.mockResolvedValue({ connected: false, needsReconnect: false, lastSyncAt: null, holdings: 0, disconnectedAt: null });
    renderCard();
    await waitFor(() => expect(getQuestradeStatus).toHaveBeenCalled());
    expect(screen.queryByTestId('questrade-card')).not.toBeInTheDocument();
  });

  it('keeps a Disconnected row after a disconnect, with the token form to reconnect', async () => {
    getQuestradeStatus.mockResolvedValue({
      connected: false,
      needsReconnect: false,
      lastSyncAt: null,
      holdings: 0,
      disconnectedAt: '2026-12-10T12:00:00Z',
    });
    renderCard();
    expect(await screen.findByText('Disconnected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Questrade' }));
    expect(screen.getByText(/Paste a new token to connect again/)).toBeInTheDocument();
    expect(screen.getByTestId('questrade-panel')).toBeInTheDocument();
  });
});
