/** `/spending/transactions`: the full list, what needs an answer, and saving one. */
import type {
  Attention,
  CountsAsRequest,
  TransactionList,
  TransactionQuery,
} from '@/features/spending/transactionContract';
import { apiRequest } from '@/lib/api/client';

const PATH = '/spending/transactions';

function required<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

export async function listTransactions(query: TransactionQuery, signal?: AbortSignal): Promise<TransactionList> {
  const params: Record<string, string> = {};
  for (const [name, value] of Object.entries(query)) {
    if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) continue;
    params[name] = Array.isArray(value) ? value.join(',') : String(value);
  }
  const fallbackMessage = 'Failed to load transactions';
  return required(await apiRequest<TransactionList>(PATH, { query: params, signal, fallbackMessage }), fallbackMessage);
}

export async function getAttention(exclude: readonly string[] = [], signal?: AbortSignal): Promise<Attention> {
  const fallbackMessage = 'Failed to load questions';
  return required(await apiRequest<Attention>(PATH, { query: { view: 'attention', ...(exclude.length > 0 ? { exclude: exclude.join(',') } : {}) }, signal, fallbackMessage }), fallbackMessage);
}

export async function setCountsAs(request: CountsAsRequest): Promise<{ appliedTo: 'one' | 'all' }> {
  const fallbackMessage = 'Failed to save your answer';
  return required(
    await apiRequest<{ appliedTo: 'one' | 'all' }>(PATH, { method: 'PUT', body: request, fallbackMessage }),
    fallbackMessage,
  );
}

export const spendingTransactionsService = { listTransactions, getAttention, setCountsAs };
