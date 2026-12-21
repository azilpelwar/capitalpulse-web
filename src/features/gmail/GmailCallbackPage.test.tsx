import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiError } from '@/lib/api/errors';
import { AuthContext, type AuthContextValue } from '@/contexts/useAuth';
import { gmailStatus } from './testFixtures';

const connectGmail = vi.fn();
const syncGmail = vi.fn();

vi.mock('@/services/gmail', () => ({
  gmailService: {
    connectGmail: (...a: unknown[]) => connectGmail(...a),
    syncGmail: (...a: unknown[]) => syncGmail(...a),
  },
}));

import GmailCallbackPage from './GmailCallbackPage';

function renderAt(path: string, auth: Partial<AuthContextValue> = { user: { id: 'user_1' } as never, loading: false }) {
  return render(
    <AuthContext.Provider value={auth as AuthContextValue}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/auth/gmail/callback" element={<GmailCallbackPage />} />
          <Route path="/connections" element={<p>Connections page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('GmailCallbackPage', () => {
  afterEach(() => vi.clearAllMocks());

  it('sends code and state, starts a sync, and lands on Connections', async () => {
    connectGmail.mockResolvedValue(gmailStatus({ connected: true }));
    syncGmail.mockResolvedValue({ fetched: 0, parsed: 0, unmatched: 0, backfill: 'running' });
    renderAt('/auth/gmail/callback?code=4/abc-code-value&state=state-value-1234567890123');
    expect(await screen.findByText('Connections page')).toBeInTheDocument();
    expect(connectGmail).toHaveBeenCalledWith('4/abc-code-value', 'state-value-1234567890123');
    expect(connectGmail).toHaveBeenCalledTimes(1);
    expect(syncGmail).toHaveBeenCalled();
  });

  it('shows our message when the state is not valid', async () => {
    connectGmail.mockRejectedValue(
      new ApiError('x', { status: 400, body: { error: { code: 'INVALID_STATE', message: 'This Gmail link has expired.' } } }),
    );
    renderAt('/auth/gmail/callback?code=c&state=s');
    expect(await screen.findByRole('alert')).toHaveTextContent('This Gmail link has expired.');
    expect(syncGmail).not.toHaveBeenCalled();
  });

  it('explains a declined consent without calling the API', async () => {
    renderAt('/auth/gmail/callback?error=access_denied&state=s');
    expect(await screen.findByRole('alert')).toHaveTextContent('access was not allowed');
    expect(connectGmail).not.toHaveBeenCalled();
  });

  it('waits for auth, and does nothing when signed out', async () => {
    renderAt('/auth/gmail/callback?code=c&state=s', { user: null, loading: false });
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign in to CapitalPulse first');
    await waitFor(() => expect(connectGmail).not.toHaveBeenCalled());
  });
});
