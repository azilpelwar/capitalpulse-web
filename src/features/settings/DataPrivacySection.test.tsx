import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext, type AuthContextValue } from '@/contexts/useAuth';
import { ApiError } from '@/lib/api/errors';

const exportAccount = vi.fn();
const deleteAccount = vi.fn();
const saveJsonFile = vi.fn();
vi.mock('@/services/account', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/account')>();
  return {
    ...actual,
    saveJsonFile: (...a: unknown[]) => saveJsonFile(...a),
    accountService: {
      exportAccount: (...a: unknown[]) => exportAccount(...a),
      deleteAccount: (...a: unknown[]) => deleteAccount(...a),
    },
  };
});

import { AccountDeletedNotice } from '@/features/settings/AccountDeletedNotice';
import { DataPrivacySection } from '@/features/settings/DataPrivacySection';
import {
  ACCOUNT_DELETED_KEY,
  ACCOUNT_DELETED_TTL_MS,
  announceAccountDeleted,
  readAccountDeleted,
} from '@/features/settings/accountDeleted';

const logout = vi.fn(async () => undefined);

function renderSection() {
  const auth: AuthContextValue = {
    user: { id: 'u1', name: 'Test User', email: 'test@example.com' },
    loading: false,
    logout,
    isAuthenticated: true,
  };
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/settings']}>
        <AccountDeletedNotice />
        <Routes>
          <Route path="/settings" element={<DataPrivacySection />} />
          <Route path="/" element={<p>Public homepage</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

function confirmDelete() {
  userEvent.click(screen.getByRole('button', { name: 'Delete account' }));
  const dialog = screen.getByRole('dialog');
  userEvent.type(within(dialog).getByLabelText('Type DELETE to confirm'), 'DELETE');
  userEvent.click(within(dialog).getByRole('button', { name: 'Delete everything' }));
  return dialog;
}

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
});
afterEach(() => {
  exportAccount.mockReset();
  deleteAccount.mockReset();
  saveJsonFile.mockReset();
  logout.mockClear();
});

describe('DataPrivacySection: download', () => {
  it('saves the export as a dated JSON file', async () => {
    exportAccount.mockResolvedValue({ version: 1, holdings: [] });
    renderSection();
    userEvent.click(screen.getByRole('button', { name: /download/i }));
    await waitFor(() => expect(saveJsonFile).toHaveBeenCalledTimes(1));
    expect(saveJsonFile).toHaveBeenCalledWith(
      { version: 1, holdings: [] },
      expect.stringMatching(/^capitalpulse-export-\d{4}-\d{2}-\d{2}\.json$/),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(/download has started/i);
  });

  it('says the download is not available when the endpoint is missing, and the page keeps working', async () => {
    exportAccount.mockRejectedValue(new ApiError('Not Found', { status: 404 }));
    renderSection();
    userEvent.click(screen.getByRole('button', { name: /download/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/not available yet/i);
    expect(saveJsonFile).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /download/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeEnabled();
  });
});

describe('DataPrivacySection: delete', () => {
  it('opens the dialog only on request and deletes nothing when it is dismissed', () => {
    renderSection();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    userEvent.click(screen.getByRole('button', { name: 'Delete account' }));
    userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Keep my account' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(deleteAccount).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
  });

  it('on success signs out, goes to the public homepage and confirms', async () => {
    window.localStorage.setItem('cp-insight-preferences', '{"dismissed":["a"],"muted":[]}');
    deleteAccount.mockResolvedValue({ deleted: true, identityDeleted: true });
    renderSection();
    confirmDelete();

    expect(await screen.findByText('Public homepage')).toBeInTheDocument();
    expect(deleteAccount).toHaveBeenCalledTimes(1);
    expect(deleteAccount).toHaveBeenCalledWith({});
    expect(logout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const notice = screen.getByTestId('account-deleted-notice');
    expect(notice).toHaveTextContent('Your account and data were deleted.');
    expect(notice).toHaveTextContent(/signed out/i);
    expect(window.localStorage.getItem('cp-insight-preferences')).toBeNull();

    userEvent.click(within(notice).getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByTestId('account-deleted-notice')).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem(ACCOUNT_DELETED_KEY)).toBeNull();
  });

  it('retries once when the sign-in could not be removed, then still leaves', async () => {
    deleteAccount
      .mockResolvedValueOnce({ deleted: true, identityDeleted: false })
      .mockRejectedValueOnce(new ApiError('nope', { status: 503 }));
    renderSection();
    confirmDelete();

    expect(await screen.findByText('Public homepage')).toBeInTheDocument();
    expect(deleteAccount).toHaveBeenCalledTimes(2);
    expect(logout).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('account-deleted-notice')).toHaveTextContent(/sign-in will be removed shortly/i);
  });

  it('still leaves the app when sign-out itself throws', async () => {
    deleteAccount.mockResolvedValue({ deleted: true, identityDeleted: true });
    logout.mockRejectedValueOnce(new Error('clerk down'));
    renderSection();
    confirmDelete();
    expect(await screen.findByText('Public homepage')).toBeInTheDocument();
  });

  it.each([
    [503, { error: { code: 'ACCOUNT_DELETE_UNAVAILABLE', message: 'x' } }, /not available right now/i],
    [404, undefined, /not available yet/i],
  ])('on %s keeps the dialog open, stays signed in and stays on the page', async (status, body, text) => {
    deleteAccount.mockRejectedValue(new ApiError('raw', { status, body }));
    renderSection();
    const dialog = confirmDelete();

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(logout).not.toHaveBeenCalled();
    expect(screen.queryByText('Public homepage')).not.toBeInTheDocument();
    expect(screen.queryByTestId('account-deleted-notice')).not.toBeInTheDocument();
  });
});

describe('account deleted note', () => {
  it('survives a reload through sessionStorage and expires', () => {
    announceAccountDeleted(true);
    expect(readAccountDeleted()).toMatchObject({ identityDeleted: true });
    expect(readAccountDeleted(Date.now() + ACCOUNT_DELETED_TTL_MS + 1000)).toBeNull();
    expect(window.sessionStorage.getItem(ACCOUNT_DELETED_KEY)).toBeNull();
  });

  it('shows on first render when the note was left by the previous page', () => {
    announceAccountDeleted(true);
    render(<AccountDeletedNotice />);
    expect(screen.getByRole('status')).toHaveTextContent('Your account and data were deleted.');
  });

  it('ignores a broken note', () => {
    window.sessionStorage.setItem(ACCOUNT_DELETED_KEY, '{not json');
    render(<AccountDeletedNotice />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
