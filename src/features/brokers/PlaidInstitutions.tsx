import { useState, useEffect, useRef } from 'react';
import { brokerService } from '@/services/broker';
import { AppIcon } from '@/design/Icons';
import { Button } from '@/components/ui/Button';
import {
  ConnectionNoteRow,
  ConnectionRow,
  ConnectionSkeletonRow,
  SyncedAgo,
} from '@/features/connections/ConnectionTable';
import { getErrorMessage } from '@/lib/api/errors';
import type {
  ConnectionPurpose,
  DisconnectedPlaidLink,
  OnHoldingsSynced,
  PlaidAccount,
  PlaidInstitution,
  SyncResult,
} from '@/types/broker';
import { normalizePlaidAccount } from '@/features/brokers/normalizePlaidAccount';
import { institutionPurpose } from '@/features/brokers/institutionPurpose';
import { holdingsSyncedCount } from '@/features/brokers/holdingsSyncedCount';

interface PlaidInstitutionsProps {
  refreshTrigger: number;
  onHoldingsSynced?: OnHoldingsSynced;
  /** Show only links that feed this part of the app. Omit to show every link. */
  purpose?: ConnectionPurpose;
  /** "Connect again" on a disconnected row: open Add connection. */
  onAddConnection?: () => void;
}


/** "2 TFSA, RRSP": the count, then the account names while they fit on the line. */
function AccountsCell({ accounts }: { accounts: PlaidAccount[] }) {
  if (accounts.length === 0) return <>–</>;
  const names = accounts.map((account) => normalizePlaidAccount(account).name).filter(Boolean);
  return (
    <span className="block truncate" title={names.join(', ')}>
      <span className="font-medium text-cp-text">{accounts.length}</span>{' '}
      <span>{names.length > 0 ? names.join(', ') : accounts.length === 1 ? 'account' : 'accounts'}</span>
    </span>
  );
}

/**
 * Connected Plaid institutions as rows of a ConnectionTable: one line each,
 * accounts and Sync/Disconnect in the row's details.
 */
const PlaidInstitutions = ({
  refreshTrigger,
  onHoldingsSynced,
  purpose,
  onAddConnection,
}: PlaidInstitutionsProps) => {
  const [institutions, setInstitutions] = useState<PlaidInstitution[]>([]);
  const [disconnected, setDisconnected] = useState<DisconnectedPlaidLink[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncingItemId, setSyncingItemId] = useState<string | null>(null);
  const [disconnectingItemId, setDisconnectingItemId] = useState<string | null>(null);

  const isLoadingRef = useRef(false);
  const lastRefreshTrigger = useRef<number | null>(null);

  // Fetch connected institutions
  const fetchInstitutions = async () => {
    // Prevent multiple simultaneous calls
    if (isLoadingRef.current) {
      return;
    }

    isLoadingRef.current = true;
    try {
      setIsLoading(true);
      setError(null);
      const response = await brokerService.getPlaidInstitutions();

      setDisconnected((response?.disconnected ?? []).filter((d) => !purpose || d.purpose === purpose));
      if (response?.institutions) {
        setInstitutions(
          purpose
            ? response.institutions.filter((inst) => institutionPurpose(inst) === purpose)
            : response.institutions,
        );
      } else {
        setInstitutions([]);
      }
    } catch (err: unknown) {
      console.error('Failed to fetch Plaid institutions:', err);
      setError(getErrorMessage(err, 'Failed to load connected institutions'));
      setInstitutions([]);
    } finally {
      setIsLoading(false);
      isLoadingRef.current = false;
    }
  };

  // Fetch on mount and when refreshTrigger changes
  useEffect(() => {
    // Only fetch if refreshTrigger actually changed or on initial mount
    if (lastRefreshTrigger.current !== refreshTrigger) {
      lastRefreshTrigger.current = refreshTrigger;
      fetchInstitutions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch only when the trigger changes
  }, [refreshTrigger]);

  // Handle sync holdings for specific institution
  const handleSync = async (itemId: string, institutionName: string) => {
    try {
      setSyncingItemId(itemId);
      setError(null);

      const response = await brokerService.syncPlaidHoldings(itemId);

      if (response?.success) {
        // Calculate holdings count
        const holdingsCount = holdingsSyncedCount(response);

        // Create syncResult object
        const syncResult: SyncResult = {
          holdingsSynced: holdingsCount,
          message: response.message || (holdingsCount > 0 ? `Synced ${holdingsCount} holding(s)` : 'No holdings found'),
          holdings: response.holdings
        };

        onHoldingsSynced?.(response.holdings, institutionName, syncResult);

        // Update last sync time in local state
        setInstitutions(prev =>
          prev.map(inst =>
            inst.item_id === itemId
              ? { ...inst, last_synced: new Date().toISOString() }
              : inst
          )
        );
      } else {
        throw new Error(response?.message || 'Failed to sync holdings');
      }
    } catch (err: unknown) {
      console.error('Failed to sync holdings:', err);
      setError(`Failed to sync ${institutionName}: ${getErrorMessage(err, '')}`);
    } finally {
      setSyncingItemId(null);
    }
  };

  // Handle disconnect institution
  const handleDisconnect = async (itemId: string, institutionName: string) => {
    if (!window.confirm(`Are you sure you want to disconnect ${institutionName}?`)) {
      return;
    }

    try {
      setDisconnectingItemId(itemId);
      setError(null);

      const response = await brokerService.disconnectPlaidInstitution(itemId);

      if (response?.success) {
        // Reload: the link moves to a "Disconnected" row.
        setInstitutions(prev => prev.filter(inst => inst.item_id !== itemId));
        void fetchInstitutions();
      } else {
        throw new Error(response?.message || 'Failed to disconnect institution');
      }
    } catch (err: unknown) {
      console.error('Failed to disconnect institution:', err);
      setError(`Failed to disconnect ${institutionName}: ${getErrorMessage(err, '')}`);
    } finally {
      setDisconnectingItemId(null);
    }
  };

  // Card links have no holdings; their transactions sync from the Spending section.
  const canSyncHoldings = purpose !== 'spending';

  if (isLoading) {
    return <ConnectionSkeletonRow label="Loading connected institutions" />;
  }

  // Nothing linked: no row. The table shows one "nothing connected" line if every source is empty.
  if (institutions.length === 0 && disconnected.length === 0) {
    return error ? <ConnectionNoteRow tone="error">{error}</ConnectionNoteRow> : null;
  }

  const busy = syncingItemId !== null || disconnectingItemId !== null;

  return (
    <>
      {error ? <ConnectionNoteRow tone="error">{error}</ConnectionNoteRow> : null}
      {institutions.map((institution) => {
        const accounts = institution.accounts ?? [];
        const lastSync = institution.last_synced ?? institution.last_sync ?? null;
        const broken = institution.status === 'login_required' || institution.status === 'error';
        return (
          <ConnectionRow
            key={institution.item_id}
            testId={`plaid-row-${institution.item_id}`}
            name={institution.institution_name}
            via="Plaid"
            accounts={<AccountsCell accounts={accounts} />}
            accountCount={accounts.length}
            lastSynced={<SyncedAgo iso={lastSync} />}
            lastSyncedAt={lastSync}
            status={broken ? 'attention' : 'connected'}
            statusLabel={institution.status === 'login_required' ? 'Sign-in needed' : broken ? 'Connection error' : undefined}
            defaultOpen={broken}
          >
            {broken ? (
              <p className="mb-3 text-sm text-cp-loss" role="status">
                {institution.status === 'login_required'
                  ? `${institution.institution_name} needs you to sign in again. Disconnect it, then add it again from "Add connection".`
                  : `${institution.institution_name} stopped syncing. Try Sync, or disconnect and add it again.`}
              </p>
            ) : null}
            {accounts.length > 0 ? (
              <ul className="divide-y divide-cp-border border-b border-cp-border" aria-label={`${institution.institution_name} accounts`}>
                {accounts.map((account, idx) => {
                  const { name: accountName, type: accountType } = normalizePlaidAccount(account);
                  return (
                    <li key={idx} className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0">
                      <span className="min-w-0 break-words font-medium text-cp-text">
                        {accountName}
                        {accountType ? ` (${accountType})` : ''}
                      </span>
                      {account.mask ? (
                        <span className="shrink-0 tabular-nums text-cp-muted">••••{account.mask}</span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="border-b border-cp-border pb-3 text-sm text-cp-muted">No accounts reported yet.</p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-3">
              <span className="text-xs text-cp-muted">
                {lastSync ? `Last synced ${new Date(lastSync).toLocaleString()}` : 'Not synced yet'}
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {canSyncHoldings ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="min-h-10 md:min-h-0"
                    disabled={busy}
                    loading={syncingItemId === institution.item_id}
                    icon={<AppIcon name="sync" size={14} />}
                    onClick={() => void handleSync(institution.item_id, institution.institution_name)}
                  >
                    Sync
                  </Button>
                ) : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDisconnect(institution.item_id, institution.institution_name)}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-cp border border-cp-border px-3 py-2 text-sm font-medium text-cp-loss transition-colors hover:border-cp-loss-border focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-0"
                >
                  {disconnectingItemId === institution.item_id ? (
                    <AppIcon name="spinner" size={14} className="motion-safe:animate-spin" />
                  ) : null}
                  Disconnect
                </button>
              </span>
            </div>
          </ConnectionRow>
        );
      })}
      {disconnected.map((d) => (
        <ConnectionRow
          key={d.ref}
          testId={`plaid-disconnected-${d.ref}`}
          name={d.institution_name}
          via="Plaid"
          lastSynced={<time dateTime={d.disconnected_at}>{new Date(d.disconnected_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</time>}
          status="not-connected"
          statusLabel="Disconnected"
          action={onAddConnection ? { label: 'Reconnect', onClick: onAddConnection } : undefined}
        >
          <p className="mb-3 text-sm text-cp-muted">
            Disconnected on {new Date(d.disconnected_at).toLocaleDateString()}. Its accounts and data were removed. Add it
            again to pick up where you left off.
          </p>
          {onAddConnection ? (
            <Button type="button" size="sm" icon={<AppIcon name="plus" size={14} />} onClick={onAddConnection}>
              Connect again
            </Button>
          ) : null}
        </ConnectionRow>
      ))}
    </>
  );
};

export default PlaidInstitutions;
