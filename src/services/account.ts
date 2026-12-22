/**
 * Account data: download a copy, or delete the account and everything in it.
 *
 * Backend contract (UI_REDESIGN_API.md):
 *   GET  /account/export -> AccountExport JSON (attachment)
 *   POST /account/delete { confirm: 'DELETE', reason?, comment? } -> DeleteAccountResponse
 * Errors come as { error: { code, message }, requestId }.
 */
import { apiRequest } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';

export const ACCOUNT_EXPORT_PATH = '/account/export';
export const ACCOUNT_DELETE_PATH = '/account/delete';

/** What the user must type, and what the backend checks. */
export const DELETE_CONFIRM_WORD = 'DELETE';
export const DELETE_COMMENT_MAX = 500;

export type DeleteReasonCode =
  | 'no_longer_needed'
  | 'missing_features'
  | 'too_complicated'
  | 'data_problems'
  | 'privacy_concerns'
  | 'switched_service'
  | 'other';

export interface DeleteAccountRequest {
  reason?: DeleteReasonCode;
  comment?: string;
}

export interface DeleteAccountResponse {
  deleted: true;
  /** false: the data is gone but the sign-in could not be deleted yet. */
  identityDeleted: boolean;
  sources?: {
    plaid?: { removed: number; failed: number };
    google?: { revoked: number; failed: number };
  };
}

/** The export is an open document; only its envelope is fixed. */
export type AccountExport = Record<string, unknown>;

/** `error.code` of a failed call, when the backend sent one. */
export function accountErrorCode(error: unknown): string | null {
  if (!isApiError(error)) return null;
  const body = error.body as { error?: { code?: unknown } | string } | undefined;
  const nested = typeof body?.error === 'object' && body.error !== null ? body.error.code : null;
  return typeof nested === 'string' ? nested : null;
}

/**
 * A sentence for the user. Never the raw server body: the status and the
 * error code pick one of our own messages.
 */
export function accountErrorMessage(error: unknown, action: 'export' | 'delete'): string {
  const status = isApiError(error) ? error.status : undefined;
  const code = accountErrorCode(error);

  if (action === 'delete') {
    if (status === 503 || code === 'ACCOUNT_DELETE_UNAVAILABLE') {
      return 'Account deletion is not available right now. Nothing was deleted. Please try again later.';
    }
    if (status === 404) {
      return 'Account deletion is not available yet. Nothing was deleted.';
    }
    if (status === 401 || status === 403) {
      return 'Your session has expired. Sign in again, then retry. Nothing was deleted.';
    }
    if (status === 400) {
      return 'The request was not accepted. Nothing was deleted. Check the confirmation and try again.';
    }
    if (status === undefined) {
      return "Couldn't reach CapitalPulse. Check your connection and try again. If you are unsure whether it went through, reload the page first.";
    }
    return 'Something went wrong and nothing was deleted. Please try again.';
  }

  if (status === 404) return 'The data download is not available yet. Please try again later.';
  if (status === 413 || code === 'EXPORT_TOO_LARGE') {
    return 'Your data is too large to download in one file. Please contact us and we will send it to you.';
  }
  if (status === 401 || status === 403) return 'Your session has expired. Sign in again, then retry.';
  if (status === undefined) return "Couldn't reach CapitalPulse. Check your connection and try again.";
  return "The download didn't finish. Please try again.";
}

export function exportFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `capitalpulse-export-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

export async function exportAccount(signal?: AbortSignal): Promise<AccountExport> {
  const data = await apiRequest<AccountExport>(ACCOUNT_EXPORT_PATH, {
    signal,
    fallbackMessage: 'Failed to export account data',
  });
  if (typeof data !== 'object' || data === null) {
    throw new Error('The export came back empty');
  }
  return data;
}

/** Hand a JSON document to the browser as a file download. */
export function saveJsonFile(data: unknown, fileName: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before the URL goes away.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function deleteAccount(request: DeleteAccountRequest = {}): Promise<DeleteAccountResponse> {
  const comment = request.comment?.trim().slice(0, DELETE_COMMENT_MAX);
  const body: Record<string, string> = { confirm: DELETE_CONFIRM_WORD };
  if (request.reason) body.reason = request.reason;
  if (comment) body.comment = comment;
  const res = await apiRequest<DeleteAccountResponse>(ACCOUNT_DELETE_PATH, {
    method: 'POST',
    body,
    fallbackMessage: 'Failed to delete account',
  });
  if (!res || res.deleted !== true) {
    throw new Error('Unexpected answer from the server');
  }
  return res;
}

export const accountService = {
  exportAccount,
  deleteAccount,
};

