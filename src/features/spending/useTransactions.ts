import { useEffect, useState } from 'react';
import type { SpendingTransactionItem, TransactionList, TransactionQuery } from '@/features/spending/transactionContract';
import { isAbortError } from '@/lib/api/errors';
import { spendingTransactionsService } from '@/services/spendingTransactions';

const TYPING_PAUSE_MS = 250;

/** `value` once it has stopped changing. */
export function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), value === '' ? 0 : TYPING_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [value]);
  return settled;
}

export interface TransactionsState {
  /** Last good answer; kept while another page or filter loads. */
  data: TransactionList | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
  /** Show a change on the rows at once, before it is saved. Returns how to take it back. */
  patch: (change: (tx: SpendingTransactionItem) => SpendingTransactionItem) => () => void;
}

/** One page of transactions. `version` changes when saved answers make the list stale; null query: ask for nothing. */
export function useTransactions(query: TransactionQuery | null, version: number): TransactionsState {
  const key = query ? JSON.stringify(query) : null;
  const [attempt, setAttempt] = useState(0);
  const request = `${version}|${attempt}|${key}`;
  const [answer, setAnswer] = useState<{ request: string; data: TransactionList | null; error: string | null }>({
    request: '',
    data: null,
    error: null,
  });

  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    spendingTransactionsService
      .listTransactions(JSON.parse(key) as TransactionQuery, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setAnswer({ request, data, error: null });
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) return;
        setAnswer((last) => ({ request, data: last.data, error: "Couldn't load your transactions. Try again in a moment." }));
      });
    return () => controller.abort();
  }, [key, request]);

  return {
    data: answer.data,
    error: answer.request === request ? answer.error : null,
    loading: key !== null && answer.request !== request,
    retry: () => setAttempt((n) => n + 1),
    patch: (change) => {
      const before = answer.data;
      const set = (data: TransactionList | null) => setAnswer((last) => ({ ...last, data }));
      if (before) set({ ...before, transactions: before.transactions.map(change) });
      // Not over an answer that came in since.
      return () => setAnswer((last) => (last.request === answer.request ? { ...last, data: before } : last));
    },
  };
}
