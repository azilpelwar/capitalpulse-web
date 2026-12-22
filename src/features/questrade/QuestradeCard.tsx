import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ConnectionRow } from '@/features/connections/ConnectionTable';
import { friendlyError } from '@/features/gmail/friendlyError';
import { formatAgo } from '@/features/spending/format';
import { questradeService } from '@/services/questrade';
import type { QuestradeStatus } from './contract';
import { QuestradeConnectPanel } from './QuestradeConnectPanel';

interface QuestradeCardProps {
  /** Bumped by the page after a connect elsewhere. */
  refreshTrigger?: number;
  onChanged?: (message: string) => void;
}

/** Connections → Investments: one Questrade row (status, sync, reconnect, disconnect). Hidden until connected. */
export function QuestradeCard({ refreshTrigger = 0, onChanged }: QuestradeCardProps) {
  const [status, setStatus] = useState<QuestradeStatus | null>(null);
  const [busy, setBusy] = useState<'sync' | 'disconnect' | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clock] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      setStatus(await questradeService.getQuestradeStatus());
    } catch {
      setStatus(null); // feature off or not reachable: show nothing
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      await load();
    })();
  }, [load, refreshTrigger]);

  // Never connected: no row. Connected once and then disconnected: keep a "Disconnected" row.
  const disconnected = !!status && !status.connected && !status.needsReconnect && status.holdings === 0;
  if (!status || (disconnected && !status.disconnectedAt)) return null;

  const sync = async () => {
    setBusy('sync');
    setError(null);
    try {
      const r = await questradeService.syncQuestrade();
      onChanged?.(`Questrade synced: ${r.holdings} holding(s) from ${r.accounts} account(s).`);
    } catch (e: unknown) {
      setError(friendlyError(e, "Couldn't sync Questrade. Try again."));
    } finally {
      setBusy(null);
      await load();
    }
  };

  const disconnect = async () => {
    setBusy('disconnect');
    setError(null);
    try {
      await questradeService.disconnectQuestrade();
      onChanged?.('Questrade disconnected and its holdings removed.');
    } catch (e: unknown) {
      setError(friendlyError(e, "Couldn't disconnect Questrade. Try again."));
    } finally {
      setBusy(null);
      setConfirming(false);
      await load();
    }
  };

  return (
    <ConnectionRow
      testId="questrade-card"
      name="Questrade"
      via="Questrade API"
      icon="holdings"
      accounts={`${status.holdings} holding${status.holdings === 1 ? '' : 's'}`}
      lastSynced={status.lastSyncAt ? formatAgo(status.lastSyncAt, clock) : undefined}
      lastSyncedAt={status.lastSyncAt}
      action={status.needsReconnect || disconnected ? { label: 'Reconnect' } : undefined}
      status={status.needsReconnect ? 'attention' : disconnected ? 'not-connected' : 'connected'}
      statusLabel={status.needsReconnect ? 'Reconnect needed' : disconnected ? 'Disconnected' : undefined}
      defaultOpen={status.needsReconnect}
    >
      {status.needsReconnect || disconnected ? (
        <>
          <p className="mb-3 text-sm text-cp-text" role="status">
            {disconnected
              ? `Disconnected${status.disconnectedAt ? ` on ${new Date(status.disconnectedAt).toLocaleDateString()}` : ''}. Paste a new token to connect again.`
              : 'Questrade stopped accepting the saved token. Generate a new one to reconnect.'}
          </p>
          <QuestradeConnectPanel
            onConnected={(r) => {
              onChanged?.(`Questrade reconnected: ${r.holdings} holding(s).`);
              void load();
            }}
          />
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="secondary" loading={busy === 'sync'} onClick={() => void sync()}>
            Sync now
          </Button>
          {confirming ? (
            <>
              <Button type="button" size="sm" variant="danger" loading={busy === 'disconnect'} onClick={() => void disconnect()}>
                Confirm disconnect
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(true)}>
              Disconnect
            </Button>
          )}
        </div>
      )}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
    </ConnectionRow>
  );
}
