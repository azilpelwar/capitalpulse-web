/** India CAS statement import (backend docs/INDIA_CAS.md). */
import { apiRequest } from '@/lib/api/client';
import type { CasCoverage, CasStatus } from '@/features/cas/contract';

function required<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

export async function getCasStatus(signal?: AbortSignal): Promise<CasStatus> {
  const res = await apiRequest<CasStatus>('/cas/status', { signal, fallbackMessage: "Couldn't load India investments" });
  return required(res, "Couldn't load India investments");
}

export async function saveCasIdentity(input: { pan: string; dob?: string | null }): Promise<{ saved: boolean; panChanged: boolean }> {
  const res = await apiRequest<{ saved: boolean; panChanged: boolean }>('/cas/identity', {
    method: 'PUT',
    body: input,
    fallbackMessage: "Couldn't save",
  });
  return required(res, "Couldn't save");
}

export async function deleteCasIdentity(): Promise<void> {
  await apiRequest<{ deleted: boolean }>('/cas/identity', { method: 'DELETE', fallbackMessage: "Couldn't remove" });
}

export async function createCamsPassword(): Promise<string> {
  const res = await apiRequest<{ password: string }>('/cas/cams-password', { method: 'POST', fallbackMessage: "Couldn't create a password" });
  return required(res, "Couldn't create a password").password;
}

/** Save the password the user typed on the CAMS / KFintech form. Never returned. */
export async function saveOwnCamsPassword(password: string): Promise<void> {
  await apiRequest<{ saved: boolean }>('/cas/cams-password', {
    method: 'POST',
    body: { password },
    fallbackMessage: "Couldn't save the password",
  });
}

export async function setCasAccountCoverage(id: number, coveredBy: Exclude<CasCoverage, 'pending'>): Promise<void> {
  await apiRequest(`/cas/accounts/${encodeURIComponent(String(id))}`, {
    method: 'PUT',
    body: { coveredBy },
    fallbackMessage: "Couldn't update the account",
  });
}

export async function uploadCasStatement(input: { fileName: string; dataBase64: string; password?: string }): Promise<{ importId: string; duplicate?: boolean }> {
  const res = await apiRequest<{ importId: string; duplicate?: boolean }>('/cas/upload', {
    method: 'POST',
    body: input,
    fallbackMessage: "Couldn't upload the statement",
  });
  return required(res, "Couldn't upload the statement");
}

/** Clears a statement that could not be imported from the list. */
export async function dismissCasImport(importId: string): Promise<void> {
  await apiRequest<{ dismissed: boolean }>(`/cas/imports/${encodeURIComponent(importId)}/dismiss`, {
    method: 'POST',
    fallbackMessage: "Couldn't dismiss the statement",
  });
}

export async function syncCasEmail(): Promise<void> {
  await apiRequest<{ started: boolean }>('/cas/sync', { method: 'POST', fallbackMessage: "Couldn't check email" });
}

export const casService = {
  getCasStatus,
  saveCasIdentity,
  deleteCasIdentity,
  createCamsPassword,
  saveOwnCamsPassword,
  setCasAccountCoverage,
  uploadCasStatement,
  dismissCasImport,
  syncCasEmail,
};
