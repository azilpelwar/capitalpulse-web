import type { SpendingSource, SpendingSummary } from '@/features/spending/contract';

/** The kiosk warns when no card source has synced for this long. */
export const STALE_AFTER_MS = 6 * 60 * 60 * 1000;

/** Newest `lastSyncAt` across sources, or null when none has synced. */
export function newestSyncAt(sources: SpendingSource[]): string | null {
  let best: number | null = null;
  let bestIso: string | null = null;
  for (const source of sources) {
    if (!source.lastSyncAt) continue;
    const t = Date.parse(source.lastSyncAt);
    if (Number.isNaN(t)) continue;
    if (best === null || t > best) {
      best = t;
      bestIso = source.lastSyncAt;
    }
  }
  return bestIso;
}

/**
 * Stale when sources exist but the newest sync is older than STALE_AFTER_MS
 * (or none has ever synced). No sources at all is an empty state, not stale.
 */
export function isSummaryStale(summary: Pick<SpendingSummary, 'sources'>, now: number): boolean {
  if (summary.sources.length === 0) return false;
  const newest = newestSyncAt(summary.sources);
  if (!newest) return true;
  return now - Date.parse(newest) > STALE_AFTER_MS;
}

/** Sources that need the user's attention (reconnect or failing). */
export function sourcesNeedingAttention(sources: SpendingSource[]): SpendingSource[] {
  return sources.filter((s) => s.status !== 'ok');
}

export function hasSpendingData(summary: SpendingSummary): boolean {
  return (
    summary.sources.length > 0 ||
    summary.recent.length > 0 ||
    summary.month.count > 0 ||
    summary.byCategory.length > 0
  );
}
