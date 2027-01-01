/** `/spending/transactions`: the full list, what needs an answer, and saving one. */
import type {
  Attention,
  BulkRequest,
  BulkResult,
  CountsAsRequest,
  SpendingTransactionItem,
  TransactionList,
  TransactionQuery,
} from '@/features/spending/transactionContract';
import { EXPORT_PAGE_SIZE } from '@/features/spending/transactionFilters';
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

export async function changeMany(request: BulkRequest): Promise<BulkResult> {
  const fallbackMessage = 'Failed to save the change';
  return required(await apiRequest<BulkResult>(PATH, { method: 'PUT', body: request, fallbackMessage }), fallbackMessage);
}

/** Put back what `changeMany` changed. */
export async function undoMany(undo: unknown): Promise<{ restored: number }> {
  const fallbackMessage = 'Failed to undo the change';
  return required(await apiRequest<{ restored: number }>(PATH, { method: 'PUT', body: { undo }, fallbackMessage }), fallbackMessage);
}

/** Every transaction a query lists, not just its page. */
export async function listEvery(query: TransactionQuery): Promise<SpendingTransactionItem[]> {
  const all = new Map<string, SpendingTransactionItem>();
  for (let page = 1, total = Infinity; (page - 1) * EXPORT_PAGE_SIZE < total; page += 1) {
    const part = await listTransactions({ ...query, page, pageSize: EXPORT_PAGE_SIZE });
    total = part.total;
    for (const tx of part.transactions) all.set(tx.id, tx);
  }
  return [...all.values()];
}

export const spendingTransactionsService = { listTransactions, listEvery, getAttention, setCountsAs, changeMany, undoMany };
