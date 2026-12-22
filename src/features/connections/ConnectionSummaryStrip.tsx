/** Providers and the summary strip for the Connections page. The logic lives in connectionSummary.ts. */
import { useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import {
  ConnectionLogoContext,
  ConnectionRegistryContext,
  ConnectionSnapshotContext,
  formatSyncedAgo,
  logoKey,
  summarizeConnections,
  type ConnectionRowSummary,
} from '@/features/connections/connectionSummary';

export function ConnectionSummaryProvider({ children }: { children: ReactNode }) {
  const [rows, setRows] = useState<ReadonlyMap<string, ConnectionRowSummary>>(() => new Map());
  const [loadingIds, setLoadingIds] = useState<ReadonlySet<string>>(() => new Set());

  const setRow = useCallback((id: string, row: ConnectionRowSummary) => {
    setRows((prev) => new Map(prev).set(id, row));
  }, []);
  const removeRow = useCallback((id: string) => {
    setRows((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
  }, []);
  const setLoading = useCallback((id: string, loading: boolean) => {
    setLoadingIds((prev) => {
      if (prev.has(id) === loading) return prev;
      const next = new Set(prev);
      if (loading) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const registry = useMemo(() => ({ setRow, removeRow, setLoading }), [setRow, removeRow, setLoading]);
  const snapshot = useMemo(() => ({ rows, loading: loadingIds.size }), [rows, loadingIds]);

  return (
    <ConnectionRegistryContext.Provider value={registry}>
      <ConnectionSnapshotContext.Provider value={snapshot}>{children}</ConnectionSnapshotContext.Provider>
    </ConnectionRegistryContext.Provider>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Tile({
  label,
  value,
  note,
  first = false,
}: {
  label: string;
  value: ReactNode;
  note: ReactNode;
  first?: boolean;
}) {
  return (
    <div
      className={`min-w-0 px-4 py-1 sm:px-6 ${
        first ? '' : 'sm:border-l sm:border-cp-border'
      } max-sm:odd:border-r max-sm:odd:border-cp-border`}
    >
      <dt className="text-xs font-medium text-cp-muted">{label}</dt>
      <dd className="mt-0.5 text-[22px] font-medium leading-tight tracking-tight text-cp-text tabular-nums">{value}</dd>
      <dd className="mt-0.5 break-words text-xs text-cp-muted">
        {note}
      </dd>
    </div>
  );
}

/** The strip itself. Reads the rows reported under the same provider. */
export function ConnectionSummaryStrip() {
  const snapshot = useContext(ConnectionSnapshotContext);
  const [now] = useState(() => Date.now());
  const rows = snapshot?.rows;
  const summary = useMemo(() => summarizeConnections(rows ? rows.values() : []), [rows]);
  if (!snapshot) return null;

  // First load: sources are still fetching and nothing has reported yet.
  if (snapshot.loading > 0 && summary.total === 0) {
    return (
      <div
        role="status"
        data-testid="connections-summary"
        className="mb-8 grid grid-cols-2 gap-y-4 rounded-cp-md border border-cp-border bg-cp-card py-4 sm:grid-cols-4"
      >
        <span className="sr-only">Loading your connections summary</span>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} aria-hidden className="animate-pulse space-y-2 px-4 py-1 sm:px-6">
            <div className="h-3 w-16 rounded bg-cp-canvas" />
            <div className="h-6 w-20 rounded bg-cp-canvas" />
            <div className="h-3 w-24 rounded bg-cp-canvas" />
          </div>
        ))}
      </div>
    );
  }

  const { connectedByBucket: c, accountsByBucket: a } = summary;
  const attention = summary.attention;

  return (
    <dl
      data-testid="connections-summary"
      aria-label="Connections summary"
      className="mb-8 grid grid-cols-2 gap-y-4 rounded-cp-md border border-cp-border bg-cp-card py-4 sm:grid-cols-4"
    >
      <Tile
        first
        label="Connected"
        value={summary.total === 0 ? '0' : `${summary.connected} of ${summary.total}`}
        note={
          summary.total === 0
            ? 'Nothing connected yet'
            : `${plural(c.investments, 'investment', 'investments')}, ${c.spending} spending`
        }
      />
      <Tile
        label="Accounts"
        value={summary.accounts ?? '–'}
        note={
          summary.accounts === null
            ? 'No accounts reported yet'
            : `${a.investments} investment, ${a.spending} bank and card`
        }
      />
      <Tile
        label="Last sync"
        value={summary.lastSync ? formatSyncedAgo(summary.lastSync.at, now) : '–'}
        note={summary.lastSync ? summary.lastSync.name : 'Nothing synced yet'}
      />
      <Tile
        label="Needs you"
        value={
          <span className="inline-flex items-center gap-2">
            {attention.length > 0 ? <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-cp-loss" /> : null}
            {attention.length}
          </span>
        }
        note={
          attention.length === 0
            ? summary.connected > 0
              ? 'Everything is syncing'
              : 'Nothing to fix'
            : attention.length === 1
              ? `${attention[0]!.name}: ${attention[0]!.label.toLowerCase()}`
              : attention.map((item) => item.name).join(', ')
        }
      />
    </dl>
  );
}

export function ConnectionLogoProvider({
  entries,
  children,
}: {
  entries: readonly { name: string; logoUrl?: string }[];
  children: ReactNode;
}) {
  const map = useMemo(() => {
    const out = new Map<string, string>();
    for (const entry of entries) {
      if (!entry.logoUrl) continue;
      const key = logoKey(entry.name);
      if (key && !out.has(key)) out.set(key, entry.logoUrl);
    }
    return out;
  }, [entries]);
  return <ConnectionLogoContext.Provider value={map}>{children}</ConnectionLogoContext.Provider>;
}

