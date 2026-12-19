import { useState, useEffect, useRef } from 'react';
import { brokerService } from '@/services/broker';
import { AppIcon } from '@/design/Icons';
import { getErrorMessage } from '@/lib/api/errors';
import type {
  ConnectionPurpose,
  OnHoldingsSynced,
  PlaidInstitution,
  SyncResult,
} from '@/types/broker';
import { normalizePlaidAccount } from '@/features/brokers/normalizePlaidAccount';
import { institutionPurpose } from '@/features/brokers/institutionPurpose';

interface PlaidInstitutionsProps {
  refreshTrigger: number;
  onHoldingsSynced?: OnHoldingsSynced;
  /** Show only links that feed this part of the app. Omit to show every link. */
  purpose?: ConnectionPurpose;
  /** Empty-state hint, e.g. where to add one. */
  emptyHint?: string;
}


/**
 * PlaidInstitutions Component - Displays connected Plaid institutions
 * @param refreshTrigger - Toggle to trigger refresh of institutions list
 * @param onHoldingsSynced - Callback when holdings are synced
 */
const PlaidInstitutions = ({
  refreshTrigger,
  onHoldingsSynced,
  purpose,
  emptyHint = 'Use "Add connection" above to link one.',
}: PlaidInstitutionsProps) => {
  const [institutions, setInstitutions] = useState<PlaidInstitution[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncingItemId, setSyncingItemId] = useState<string | 'all' | null>(null);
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
        const holdingsCount = response.holdings ? (Array.isArray(response.holdings) ? response.holdings.length : response.holdingsSynced || 0) : 0;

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
              ? { ...inst, last_sync: new Date().toISOString() }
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

  // Handle sync all institutions
  const handleSyncAll = async () => {
    try {
      setSyncingItemId('all');
      setError(null);

      const response = await brokerService.syncAllPlaidHoldings();

      if (response?.success) {
        // Calculate holdings count
        const holdingsCount = response.holdings ? (Array.isArray(response.holdings) ? response.holdings.length : response.holdingsSynced || 0) : 0;

        // Create syncResult object
        const syncResult: SyncResult = {
          holdingsSynced: holdingsCount,
          message: response.message || (holdingsCount > 0 ? `Synced ${holdingsCount} holding(s) from all institutions` : 'No holdings found'),
          holdings: response.holdings
        };

        onHoldingsSynced?.(response.holdings, 'All Institutions', syncResult);

        // Refresh institutions list to update sync times
        await fetchInstitutions();
      } else {
        throw new Error(response?.message || 'Failed to sync all holdings');
      }
    } catch (err: unknown) {
      console.error('Failed to sync all holdings:', err);
      setError(`Failed to sync all institutions: ${getErrorMessage(err, '')}`);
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
        // Remove from local state
        setInstitutions(prev => prev.filter(inst => inst.item_id !== itemId));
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
    return (
      <div className="relative flex flex-col gap-3" role="status">
        <p className="sr-only">Loading connected institutions</p>
        {[0, 1].map((row) => (
          <div
            key={row}
            aria-hidden="true"
            className="animate-pulse rounded-cp-md border border-cp-border bg-cp-card p-4"
          >
            <div className="mb-3 flex items-center gap-3">
              <div className="h-10 w-10 rounded-cp bg-cp-canvas" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-1/3 rounded bg-cp-canvas" />
                <div className="h-3 w-1/4 rounded bg-cp-canvas" />
              </div>
            </div>
            <div className="flex gap-2">
              <div className="h-9 flex-1 rounded-cp bg-cp-canvas" />
              <div className="h-9 flex-1 rounded-cp bg-cp-canvas" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (institutions.length === 0) {
    return (
      <div className="text-center p-6 bg-cp-canvas rounded-cp border border-cp-border">
        <AppIcon name="bank" size={28} className="text-cp-muted mx-auto mb-2" />
        <p className="text-sm text-cp-muted">Nothing connected yet</p>
        <p className="text-xs text-cp-muted mt-1">{emptyHint}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 bg-cp-canvas border border-cp-border rounded-cp">
          <div className="flex items-center gap-2">
            <AppIcon name="comment" size={16} className="text-cp-loss flex-shrink-0" />
            <p className="text-sm text-cp-loss">{error}</p>
          </div>
        </div>
      )}

      {/* Sync All Button */}
      {canSyncHoldings && institutions.length > 1 && (
        <button
          onClick={handleSyncAll}
          disabled={syncingItemId !== null}
          className="w-full bg-cp-accent hover:opacity-90 disabled:opacity-50 text-white font-medium py-2 px-4 rounded-cp transition-opacity duration-200 flex items-center justify-center gap-2"
        >
          {syncingItemId === 'all' ? (
            <>
              <AppIcon name="spinner" size={16} className="animate-spin" />
              <span>Syncing All...</span>
            </>
          ) : (
            <>
              <AppIcon name="sync" size={16} />
              <span>Sync All Institutions</span>
            </>
          )}
        </button>
      )}

      {/* Connected Institutions List */}
      <div className="space-y-3">
        {institutions.map((institution) => (
          <div
            key={institution.item_id}
            className="bg-cp-card border border-cp-border rounded-cp-md p-4"
          >
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-cp-canvas border border-cp-border rounded-cp flex items-center justify-center">
                  <AppIcon name="bank" size={18} className="text-cp-muted" />
                </div>
                <div>
                  <h4 className="text-sm font-medium text-cp-text">
                    {institution.institution_name}
                  </h4>
                  {institution.accounts && (
                    <p className="text-xs text-cp-muted">
                      {institution.accounts.length} account{institution.accounts.length !== 1 ? 's' : ''}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <AppIcon name="check" size={14} className="text-cp-gain" />
                <span className="text-xs text-cp-gain font-medium">Connected</span>
              </div>
            </div>

            {/* Last Sync Info */}
            {institution.last_sync && (
              <div className="mb-3 p-2 bg-cp-canvas rounded-cp text-xs text-cp-muted">
                Last synced: {new Date(institution.last_sync).toLocaleString()}
              </div>
            )}

            {/* Account Details */}
            {institution.accounts && institution.accounts.length > 0 && (
              <div className="mb-3 space-y-1">
                {institution.accounts.map((account, idx) => {
                  const { name: accountName, type: accountType } = normalizePlaidAccount(account);

                  return (
                    <div key={idx} className="text-xs text-cp-muted flex items-center justify-between">
                      <span>
                        {accountName}{accountType ? ` (${accountType})` : ''}
                      </span>
                      {account.mask && (
                        <span className="text-cp-muted tabular-nums">****{account.mask}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-2">
              {canSyncHoldings && (
              <button
                onClick={() => handleSync(institution.item_id, institution.institution_name)}
                disabled={syncingItemId !== null || disconnectingItemId !== null}
                className="flex-1 bg-cp-accent hover:opacity-90 disabled:opacity-50 text-white text-sm font-medium py-2 px-3 rounded-cp transition-opacity duration-200 flex items-center justify-center gap-1"
              >
                {syncingItemId === institution.item_id ? (
                  <>
                    <AppIcon name="spinner" size={12} className="animate-spin" />
                    <span>Syncing...</span>
                  </>
                ) : (
                  <>
                    <AppIcon name="sync" size={12} />
                    <span>Sync</span>
                  </>
                )}
              </button>
              )}

              <button
                onClick={() => handleDisconnect(institution.item_id, institution.institution_name)}
                disabled={syncingItemId !== null || disconnectingItemId !== null}
                className="flex-1 border border-cp-border text-cp-loss hover:bg-cp-canvas disabled:opacity-50 text-sm font-medium py-2 px-3 rounded-cp transition-colors duration-200 flex items-center justify-center gap-1"
              >
                {disconnectingItemId === institution.item_id ? (
                  <>
                    <AppIcon name="spinner" size={12} className="animate-spin" />
                    <span>Disconnecting...</span>
                  </>
                ) : (
                  <>
                    <AppIcon name="trash" size={12} />
                    <span>Disconnect</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default PlaidInstitutions;
