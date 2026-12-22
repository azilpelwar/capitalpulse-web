/**
 * Summary strip at the top of Connections: connected count, accounts, last
 * sync, needs attention.
 *
 * Each source (Plaid, Kite, Questrade, CAS, Gmail) loads its own data and
 * renders its own rows, so the page has no single list to count. Instead every
 * `ConnectionRow` reports what it shows to this provider and the strip adds it
 * up. A new source gets counted with no change here.
 */
import { createContext, useContext, useEffect } from 'react';

export type ConnectionBucket = 'investments' | 'spending';

/** What one row tells the summary. Mirrors what the row prints. */
export interface ConnectionRowSummary {
  name: string;
  bucket: ConnectionBucket | null;
  status: 'connected' | 'not-connected' | 'attention' | 'connecting';
  statusLabel?: string;
  /** Accounts the source reports for this connection; undefined when it does not say. */
  accountCount?: number;
  /** ISO time of the last sync; null or undefined when unknown. */
  lastSyncedAt?: string | null;
}

export interface ConnectionSummaryRegistry {
  setRow: (id: string, row: ConnectionRowSummary) => void;
  removeRow: (id: string) => void;
  setLoading: (id: string, loading: boolean) => void;
}

export interface ConnectionSummarySnapshot {
  rows: ReadonlyMap<string, ConnectionRowSummary>;
  loading: number;
}

export const ConnectionRegistryContext = createContext<ConnectionSummaryRegistry | null>(null);
export const ConnectionSnapshotContext = createContext<ConnectionSummarySnapshot | null>(null);
/** Which section a table's rows belong to. */
export const ConnectionBucketContext = createContext<ConnectionBucket | null>(null);

/** Called by ConnectionRow: report this row while it is on screen. No-op outside a provider. */
export function useReportConnectionRow(id: string, row: ConnectionRowSummary, enabled = true): void {
  const registry = useContext(ConnectionRegistryContext);
  const { name, bucket, status, statusLabel, accountCount, lastSyncedAt } = row;
  useEffect(() => {
    if (!registry || !enabled) return undefined;
    registry.setRow(id, { name, bucket, status, statusLabel, accountCount, lastSyncedAt });
    return () => registry.removeRow(id);
  }, [registry, enabled, id, name, bucket, status, statusLabel, accountCount, lastSyncedAt]);
}

/** Called by ConnectionSkeletonRow: a source is still loading. */
export function useReportConnectionLoading(id: string): void {
  const registry = useContext(ConnectionRegistryContext);
  useEffect(() => {
    if (!registry) return undefined;
    registry.setLoading(id, true);
    return () => registry.setLoading(id, false);
  }, [registry, id]);
}

export interface ConnectionSummary {
  total: number;
  connected: number;
  connectedByBucket: Record<ConnectionBucket, number>;
  /** null: no connected source reports its accounts. */
  accounts: number | null;
  accountsByBucket: Record<ConnectionBucket, number>;
  lastSync: { at: string; name: string } | null;
  attention: { name: string; label: string }[];
}

/** Pure: add up the rows. A disconnected row counts in `total` only. */
export function summarizeConnections(rows: Iterable<ConnectionRowSummary>): ConnectionSummary {
  const summary: ConnectionSummary = {
    total: 0,
    connected: 0,
    connectedByBucket: { investments: 0, spending: 0 },
    accounts: null,
    accountsByBucket: { investments: 0, spending: 0 },
    lastSync: null,
    attention: [],
  };
  for (const row of rows) {
    summary.total += 1;
    if (row.status === 'not-connected') continue;
    summary.connected += 1;
    if (row.bucket) summary.connectedByBucket[row.bucket] += 1;
    if (typeof row.accountCount === 'number' && Number.isFinite(row.accountCount)) {
      summary.accounts = (summary.accounts ?? 0) + row.accountCount;
      if (row.bucket) summary.accountsByBucket[row.bucket] += row.accountCount;
    }
    if (row.lastSyncedAt) {
      const at = Date.parse(row.lastSyncedAt);
      if (Number.isFinite(at) && (!summary.lastSync || at > Date.parse(summary.lastSync.at))) {
        summary.lastSync = { at: row.lastSyncedAt, name: row.name };
      }
    }
    if (row.status === 'attention') {
      summary.attention.push({ name: row.name, label: row.statusLabel ?? 'Needs attention' });
    }
  }
  return summary;
}

/** "40 min ago", "2 h ago", "Yesterday", then a short date. */
export function formatSyncedAgo(iso: string, now: number): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return '–';
  const mins = Math.round((now - at) / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)} h ago`;
  if (mins < 48 * 60) return 'Yesterday';
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/**
 * Institution logos by name, from the connections catalog the page already
 * loads for "Add connection". Rows look their own name up; no match means the
 * neutral fallback.
 */
export const ConnectionLogoContext = createContext<ReadonlyMap<string, string> | null>(null);

export const logoKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function useConnectionLogo(name: string): string | undefined {
  const map = useContext(ConnectionLogoContext);
  return map?.get(logoKey(name));
}
