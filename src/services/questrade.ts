/** Questrade personal-token connection (backend docs/QUESTRADE.md). */
import { apiRequest } from '@/lib/api/client';
import type { QuestradeStatus, QuestradeSyncResult } from '@/features/questrade/contract';

function required<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

export async function getQuestradeStatus(signal?: AbortSignal): Promise<QuestradeStatus> {
  const res = await apiRequest<QuestradeStatus>('/questrade/status', { signal, fallbackMessage: "Couldn't load Questrade" });
  return required(res, "Couldn't load Questrade");
}

export async function connectQuestrade(refreshToken: string): Promise<QuestradeSyncResult> {
  const res = await apiRequest<QuestradeSyncResult>('/questrade/connect', {
    method: 'POST',
    body: { refreshToken },
    fallbackMessage: "Couldn't connect Questrade",
  });
  return required(res, "Couldn't connect Questrade");
}

export async function syncQuestrade(): Promise<QuestradeSyncResult> {
  const res = await apiRequest<QuestradeSyncResult>('/questrade/sync', { method: 'POST', fallbackMessage: "Couldn't sync Questrade" });
  return required(res, "Couldn't sync Questrade");
}

export async function disconnectQuestrade(): Promise<void> {
  await apiRequest<{ disconnected: boolean }>('/questrade/connection', {
    method: 'DELETE',
    fallbackMessage: "Couldn't disconnect Questrade",
  });
}

export const questradeService = { getQuestradeStatus, connectQuestrade, syncQuestrade, disconnectQuestrade };
