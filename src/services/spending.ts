/**
 * Spending dashboard endpoints. Thin wrappers over apiRequest.
 * Signed-in calls carry the Clerk JWT; the widget call is public and uses a widget token.
 */
import { apiRequest } from '@/lib/api/client';
import {
  WIDGET_TOKEN_HEADER,
  type CreatedWidgetToken,
  type MerchantCategoryResponse,
  type RevokeWidgetTokenResponse,
  type SpendingCategory,
  type SpendingLinkTokenResponse,
  type SpendingSummary,
  type SpendingSyncResponse,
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
  category: SpendingCategory,
): Promise<MerchantCategoryResponse> {
  const res = await apiRequest<MerchantCategoryResponse>('/spending/merchant-category', {
    method: 'PUT',
    body: { merchant, category },
    fallbackMessage: 'Failed to update category',
  });
  return required(res, 'Failed to update category');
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
  setMerchantCategory,
  createWidgetToken,
  listWidgetTokens,
  revokeWidgetToken,
  createSpendingLinkToken,
  exchangeSpendingPublicToken,
  syncSpendingTransactions,
  getWidgetSummary,
};
