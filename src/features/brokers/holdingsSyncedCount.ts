import type { HoldingsSyncResponse } from '@/types/broker';

/** Holdings count from any holdings-sync response shape the backend sends. */
export function holdingsSyncedCount(response: HoldingsSyncResponse | undefined): number {
  if (!response) return 0;
  if (Array.isArray(response.holdings)) return response.holdings.length;
  return response.holdingsSynced ?? response.sync?.holdingsSynced ?? response.total_holdings_synced ?? 0;
}

/**
 * What to tell the user after "Sync holdings" for every institution. An
 * institution that was not updated is always named: its figures are as old as
 * its last sync that worked, and a plain "synced" would hide that.
 */
export function syncAllNotice(response: HoldingsSyncResponse | undefined): string {
  const failed = response?.failed ?? [];
  const names = (rows: typeof failed) => rows.map((row) => row.institution).join(', ');
  const signIn = failed.filter((row) => row.needsLogin);
  const other = failed.filter((row) => !row.needsLogin);
  const problems = [
    signIn.length > 0 ? `${names(signIn)} ${signIn.length === 1 ? 'needs' : 'need'} a new sign-in.` : '',
    other.length > 0 ? `${names(other)} could not be reached. Try again in a minute.` : '',
  ].filter(Boolean);

  if (!response?.success) {
    return problems.length > 0
      ? `Nothing was updated. ${problems.join(' ')}`
      : "The holdings sync didn't finish. Try again in a minute.";
  }
  const count = holdingsSyncedCount(response);
  const done = count > 0 ? `Synced ${count} holding(s).` : response.message || 'Sync finished. Check Holdings for updates.';
  return problems.length > 0 ? `${done} Not updated: ${problems.join(' ')}` : done;
}
