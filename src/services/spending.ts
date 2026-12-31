/**
 * Spending dashboard endpoints. Thin wrappers over apiRequest.
 * Signed-in calls carry the Clerk JWT; the widget call is public and uses a widget token.
 */
import { apiRequest } from '@/lib/api/client';
import {
  WIDGET_TOKEN_HEADER,
  type CategoryKey,
  type CreateCategoryResponse,
  type CreatedWidgetToken,
  type DeleteCategoryResponse,
  type LeftOut,
  type LeftOutPayee,
  type MatchDecision,
  type SpendingMatches,
  type RecategorizeResponse,
  type MerchantCategoryResponse,
  type RevokeWidgetTokenResponse,
  type SpendingLinkTokenResponse,
  type SpendingSummary,
  type SpendingSyncResponse,
  type TreatAs,
  type WidgetTokenListResponse,
} from '@/features/spending/contract';
import type { SuccessResponse } from '@/types/broker';

function required<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

export async function getSpendingSummary(
  tz: string,
  signal?: AbortSignal,
): Promise<SpendingSummary> {
  const res = await apiRequest<SpendingSummary>('/spending/summary', {
    query: { tz },
    signal,
    fallbackMessage: 'Failed to load spending',
  });
  return required(res, 'Failed to load spending');
}

export async function setMerchantCategory(
  merchant: string,
  category: CategoryKey,
): Promise<MerchantCategoryResponse> {
  const res = await apiRequest<MerchantCategoryResponse>('/spending/merchant-category', {
    method: 'PUT',
    body: { merchant, category },
    fallbackMessage: 'Failed to update category',
  });
  return required(res, 'Failed to update category');
}

/** Count or leave out money to (debit) or from (credit) a payee, past and later. */
export async function setPayeeTreatment(
  merchant: string,
  direction: LeftOutPayee['direction'],
  treatAs: TreatAs,
): Promise<MerchantCategoryResponse> {
  const res = await apiRequest<MerchantCategoryResponse>('/spending/merchant-category', {
    method: 'PUT',
    body: { merchant, direction, treatAs },
    fallbackMessage: 'Failed to update payee',
  });
  return required(res, 'Failed to update payee');
}

/** Payees whose money counts nowhere; null when the backend doesn't have this yet. */
export async function listLeftOut(signal?: AbortSignal): Promise<LeftOut | null> {
  const res = await apiRequest<{ leftOut?: LeftOutPayee[]; countPeople?: boolean }>('/spending/categories', {
    signal,
    fallbackMessage: 'Failed to load transfers',
  });
  return res?.leftOut ? { payees: res.leftOut, countPeople: res.countPeople ?? true } : null;
}

/** What was matched automatically, and what needs the user's decision. */
export async function listMatches(signal?: AbortSignal): Promise<SpendingMatches> {
  const res = await apiRequest<SpendingMatches>('/spending/matches', { signal, fallbackMessage: 'Failed to load matches' });
  return required(res, 'Failed to load matches');
}

/** Say whether two transactions are one. The answer also guides later matches. */
export async function decideMatch(
  match: { a: { id: string }; b: { id: string } | null },
  decision: MatchDecision,
): Promise<void> {
  await apiRequest('/spending/matches', {
    method: 'PUT',
    body: { a: match.a.id, b: match.b?.id ?? null, decision },
    fallbackMessage: 'Failed to save your answer',
  });
}

/** Add a custom category. Rejects with the server's message on 400 / 409. */
export async function createCategory(label: string): Promise<CreateCategoryResponse> {
  const res = await apiRequest<CreateCategoryResponse>('/spending/categories', {
    method: 'POST',
    body: { label },
    fallbackMessage: 'Failed to add category',
  });
  return required(res, 'Failed to add category');
}

/** Remove a custom category; its purchases go back to automatic categories. */
export async function deleteCategory(key: string): Promise<DeleteCategoryResponse> {
  const res = await apiRequest<DeleteCategoryResponse>(`/spending/categories/${encodeURIComponent(key)}`, {
    method: 'DELETE',
    fallbackMessage: 'Failed to remove category',
  });
  return required(res, 'Failed to remove category');
}

/** Re-run automatic categories on purchases you haven't set yourself. */
export async function recategorize(): Promise<RecategorizeResponse> {
  const res = await apiRequest<RecategorizeResponse>('/spending/recategorize', {
    method: 'POST',
    fallbackMessage: 'Failed to re-run categories',
  });
  return required(res, 'Failed to re-run categories');
}

export async function createWidgetToken(label: string): Promise<CreatedWidgetToken> {
  const res = await apiRequest<CreatedWidgetToken>('/spending/widget-tokens', {
    method: 'POST',
    body: { label },
    fallbackMessage: 'Failed to create widget link',
  });
  return required(res, 'Failed to create widget link');
}

export async function listWidgetTokens(): Promise<WidgetTokenListResponse> {
  const res = await apiRequest<WidgetTokenListResponse>('/spending/widget-tokens', {
    fallbackMessage: 'Failed to load widget links',
  });
  return required(res, 'Failed to load widget links');
}

export async function revokeWidgetToken(id: string): Promise<RevokeWidgetTokenResponse> {
  const res = await apiRequest<RevokeWidgetTokenResponse>(
    `/spending/widget-tokens/${encodeURIComponent(id)}`,
    { method: 'DELETE', fallbackMessage: 'Failed to revoke widget link' },
  );
  return required(res, 'Failed to revoke widget link');
}

/** Plaid Link token for linking a credit card (transactions product). */
export async function createSpendingLinkToken(): Promise<SpendingLinkTokenResponse> {
  const res = await apiRequest<SpendingLinkTokenResponse>('/plaid', {
    method: 'POST',
    body: { action: 'create_link_token', purpose: 'spending' },
    fallbackMessage: 'Failed to start card connection',
  });
  return required(res, 'Failed to start card connection');
}

export async function exchangeSpendingPublicToken(publicToken: string): Promise<SuccessResponse> {
  const res = await apiRequest<SuccessResponse>('/plaid', {
    method: 'POST',
    body: { action: 'exchange_token', public_token: publicToken, purpose: 'spending' },
    fallbackMessage: 'Failed to connect card',
  });
  return required(res, 'Failed to connect card');
}

export async function syncSpendingTransactions(): Promise<SpendingSyncResponse> {
  const res = await apiRequest<SpendingSyncResponse>('/plaid', {
    method: 'POST',
    body: { action: 'sync_transactions' },
    fallbackMessage: 'Failed to sync card transactions',
  });
  return required(res, 'Failed to sync card transactions');
}

/** Public, read-only. No Clerk; the widget token goes in a header (never the URL). */
export async function getWidgetSummary(
  token: string,
  tz: string,
  signal?: AbortSignal,
): Promise<SpendingSummary> {
  const res = await apiRequest<SpendingSummary>('/spending/widget', {
    query: { tz },
    signal,
    skipAuth: true,
    extraHeaders: { [WIDGET_TOKEN_HEADER]: token },
    fallbackMessage: 'Failed to load spending',
  });
  return required(res, 'Failed to load spending');
}

export const spendingService = {
  getSpendingSummary,
  setPayeeTreatment,
  listLeftOut,
  listMatches,
  decideMatch,
  setMerchantCategory,
  createCategory,
  deleteCategory,
  recategorize,
  createWidgetToken,
  listWidgetTokens,
  revokeWidgetToken,
  createSpendingLinkToken,
  exchangeSpendingPublicToken,
  syncSpendingTransactions,
  getWidgetSummary,
};
