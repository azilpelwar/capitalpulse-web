/**
 * iPhone capture setup: phone tokens and the list of texts the rules couldn't read.
 * The capture itself is posted by the user's Apple Shortcut, not by this app.
 */
import { apiRequest } from '@/lib/api/client';
import type { CaptureReviewItem, CaptureSetup, CaptureTokenInfo, CreatedCaptureToken } from '@/features/iphone/contract';

function required<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

/** Phone tokens plus the shared Shortcut link (null on an older backend or before the owner sets it). */
export async function listCaptureTokens(): Promise<CaptureSetup> {
  const res = await apiRequest<{ tokens: CaptureTokenInfo[]; shortcutUrl?: string | null }>('/spending/capture-tokens', {
    fallbackMessage: "Couldn't load your phone tokens",
  });
  const body = required(res, "Couldn't load your phone tokens");
  return { tokens: body.tokens, shortcutUrl: body.shortcutUrl ?? null };
}

export async function createCaptureToken(label: string): Promise<CreatedCaptureToken> {
  const res = await apiRequest<CreatedCaptureToken>('/spending/capture-tokens', {
    method: 'POST',
    body: { label },
    fallbackMessage: "Couldn't create a phone token",
  });
  return required(res, "Couldn't create a phone token");
}

export async function revokeCaptureToken(id: string): Promise<void> {
  await apiRequest<{ revoked: boolean }>(`/spending/capture-tokens/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    fallbackMessage: "Couldn't revoke the phone token",
  });
}

export async function getCaptureReview(): Promise<CaptureReviewItem[]> {
  const res = await apiRequest<{ items: CaptureReviewItem[] }>('/spending/capture/review', {
    fallbackMessage: "Couldn't load texts to review",
  });
  return required(res, "Couldn't load texts to review").items;
}

export async function dismissCaptureReview(id: string): Promise<void> {
  await apiRequest<{ dismissed: boolean }>(`/spending/capture/review/${encodeURIComponent(id)}/dismiss`, {
    method: 'POST',
    fallbackMessage: "Couldn't dismiss the text",
  });
}

export const captureService = {
  listCaptureTokens,
  createCaptureToken,
  revokeCaptureToken,
  getCaptureReview,
  dismissCaptureReview,
};
