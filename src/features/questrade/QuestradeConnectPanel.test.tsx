import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ApiError } from '@/lib/api/errors';

const connectQuestrade = vi.fn();
vi.mock('@/services/questrade', () => ({
  questradeService: { connectQuestrade: (...a: unknown[]) => connectQuestrade(...a) },
}));

import { QuestradeConnectPanel } from './QuestradeConnectPanel';

describe('QuestradeConnectPanel', () => {
  afterEach(() => vi.clearAllMocks());

  it('sends the pasted token and reports the result', async () => {
    connectQuestrade.mockResolvedValue({ connected: true, holdings: 3, accounts: 2 });
    const onConnected = vi.fn();
    render(<QuestradeConnectPanel onConnected={onConnected} />);
    expect(screen.getByRole('button', { name: /Connect/ })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Questrade token'), { target: { value: '  exampleToken_abcdefghijkl  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Connect/ }));
    await waitFor(() => expect(onConnected).toHaveBeenCalledWith({ connected: true, holdings: 3, accounts: 2 }));
    expect(connectQuestrade).toHaveBeenCalledWith('exampleToken_abcdefghijkl');
  });

  it('shows our message when Questrade refuses the token', async () => {
    connectQuestrade.mockRejectedValue(
      new ApiError('x', {
        status: 400,
        body: { error: { code: 'QUESTRADE_TOKEN_INVALID', message: 'Questrade did not accept this token.' } },
      }),
    );
    render(<QuestradeConnectPanel onConnected={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Questrade token'), { target: { value: 'exampleToken_abcdefghijkl' } });
    fireEvent.click(screen.getByRole('button', { name: /Connect/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Questrade did not accept this token.');
  });
});
