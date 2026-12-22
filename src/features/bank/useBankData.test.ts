// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useBankData } from '@/features/bank/useBankData';
import type { AuthHeaders } from '@/types/api';
import type { BankAccount, BankTransaction, GmailStatus } from '@/types/bank';

const getAuthHeaders = vi.fn();
const getGmailStatus = vi.fn();
const getAccountsAndTransactions = vi.fn();

vi.mock('@/lib/api/auth', () => ({
  getAuthHeaders: (...args: unknown[]) => getAuthHeaders(...args),
}));

vi.mock('@/services/bank', () => ({
  bankService: {
    getGmailStatus: (...args: unknown[]) => getGmailStatus(...args),
    getAccountsAndTransactions: (...args: unknown[]) => getAccountsAndTransactions(...args),
  },
}));

const headers: AuthHeaders = {
  Authorization: 'Bearer test',
  'Content-Type': 'application/json',
};

const connectedStatus: GmailStatus = {
  connected: true,
  isActive: true,
  email: 'user@example.com',
};

const accounts: BankAccount[] = [
  {
    id: 'a1',
    bank_name: 'Test Bank',
    account_type: 'checking',
  },
];

const transactions: BankTransaction[] = [
  {
    id: 't1',
    bank_account_id: 'a1',
    transaction_type: 'credit',
    amount: 10,
    transaction_date: '2026-01-01',
  },
];

describe('useBankData', () => {
  beforeEach(() => {
    getAuthHeaders.mockReset();
    getGmailStatus.mockReset();
    getAccountsAndTransactions.mockReset();
    getAuthHeaders.mockResolvedValue(headers);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('starts in a loading state before initialization settles', () => {
    getGmailStatus.mockReturnValue(new Promise(() => {}));
    getAccountsAndTransactions.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useBankData());

    expect(result.current.loadingAccounts).toBe(true);
    expect(result.current.loadingTransactions).toBe(true);
    expect(result.current.gmailConnected).toBe(false);
    expect(result.current.accounts).toEqual([]);
  });

  it('loads gmail status, accounts, and transactions together when disconnected', async () => {
    getGmailStatus.mockResolvedValue({
      connected: false,
      isActive: false,
    } satisfies GmailStatus);
    getAccountsAndTransactions.mockResolvedValue({ accounts: [], transactions: [] });

    const { result } = renderHook(() => useBankData());

    await waitFor(() => {
      expect(result.current.loadingAccounts).toBe(false);
    });

    expect(getGmailStatus).toHaveBeenCalledWith(expect.any(AbortSignal), headers);
    expect(getAccountsAndTransactions).toHaveBeenCalledWith(
      { limit: 100 },
      headers,
      expect.any(AbortSignal),
    );
    expect(result.current.gmailConnected).toBe(false);
    expect(result.current.gmailStatus).toEqual({
      connected: false,
      isActive: false,
    });
    expect(result.current.loadingTransactions).toBe(false);
    expect(result.current.gmailLoading).toBe(false);
  });

  it('fetches accounts and transactions when gmail is connected and active', async () => {
    getGmailStatus.mockResolvedValue(connectedStatus);
    getAccountsAndTransactions.mockResolvedValue({ accounts, transactions });

    const { result } = renderHook(() => useBankData());

    await waitFor(() => {
      expect(result.current.accounts).toEqual(accounts);
    });

    expect(getAccountsAndTransactions).toHaveBeenCalledWith(
      { limit: 100 },
      headers,
      expect.any(AbortSignal),
    );
    expect(result.current.gmailConnected).toBe(true);
    expect(result.current.transactions).toEqual(transactions);
    expect(result.current.loadingAccounts).toBe(false);
    expect(result.current.loadingTransactions).toBe(false);
  });

  it('handleSyncComplete re-runs initialization', async () => {
    getGmailStatus
      .mockResolvedValueOnce({ connected: false, isActive: false })
      .mockResolvedValueOnce(connectedStatus);
    getAccountsAndTransactions.mockResolvedValue({ accounts, transactions });

    const { result } = renderHook(() => useBankData());

    await waitFor(() => {
      expect(result.current.loadingAccounts).toBe(false);
    });
    expect(result.current.gmailConnected).toBe(false);

    await act(async () => {
      result.current.handleSyncComplete();
    });

    await waitFor(() => {
      expect(result.current.gmailConnected).toBe(true);
    });
    expect(result.current.accounts).toEqual(accounts);
  });
});
