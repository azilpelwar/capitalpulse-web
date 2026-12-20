import type { HoldingsSyncResponse } from '@/types/broker';

/** Holdings count from any holdings-sync response shape the backend sends. */
export function holdingsSyncedCount(response: HoldingsSyncResponse | undefined): number {
  if (!response) return 0;
  if (Array.isArray(response.holdings)) return response.holdings.length;
  return response.holdingsSynced ?? response.sync?.holdingsSynced ?? response.total_holdings_synced ?? 0;
}
