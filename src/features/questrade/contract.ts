/** Mirrors the backend's /questrade/* responses. */
export interface QuestradeStatus {
  connected: boolean;
  /** Questrade refused the stored token; the user must paste a new one. */
  needsReconnect: boolean;
  lastSyncAt: string | null;
  holdings: number;
  /** Set after the user disconnected (older backends omit it). */
  disconnectedAt?: string | null;
}

export interface QuestradeSyncResult {
  holdings: number;
  accounts: number;
  connected?: boolean;
}

export const QUESTRADE_API_CENTRE_URL = 'https://www.questrade.com/api/documentation/getting-started';
