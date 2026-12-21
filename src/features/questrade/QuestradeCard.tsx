import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { AppIcon } from '@/design/Icons';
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

/** Connections → Investments: Questrade status, sync, reconnect, disconnect. Hidden until connected. */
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

  if (!status || (!status.connected && !status.needsReconnect && status.holdings === 0)) return null;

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
    <div className="rounded-cp-md border border-cp-border bg-cp-card p-6" data-testid="questrade-card">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-cp border border-cp-border bg-cp-canvas">
          <AppIcon name="holdings" size={20} className="text-cp-muted" />
        </div>
        <div>
          <h3 className="text-[17px] font-medium text-cp-text">Questrade</h3>
          <p className="text-xs text-cp-muted">
            via Questrade API · {status.holdings} holding(s)
            {status.lastSyncAt ? ` · synced ${formatAgo(status.lastSyncAt, clock)}` : ''}
          </p>
        </div>
      </div>
      {status.needsReconnect ? (
        <>
          <p className="mb-3 text-sm text-cp-text" role="status">
            Questrade stopped accepting the saved token. Generate a new one to reconnect.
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
    </div>
  );
}
