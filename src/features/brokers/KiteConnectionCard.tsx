import { useState, useEffect, useRef } from 'react';
import { AppIcon } from '@/design/Icons';
import { Button } from '@/components/ui/Button';
import {
  ConnectionRow,
  ConnectionSkeletonRow,
  SyncedAgo,
  type ConnectionRowStatus,
} from '@/features/connections/ConnectionTable';
import { ErrorNote } from '@/features/brokers/ErrorNote';
import { brokerService } from '@/services/broker';
import { getBrokerConfig } from '@/config/brokers';
import { getErrorMessage, isApiError } from '@/lib/api/errors';
import type {
  BrokerId,
  BrokerStatusResponse,
  ConnectionStatus,
  OnConnectionChange,
  OnHoldingsSynced,
  SyncResult,
} from '@/types/broker';

interface BrokerUserInfo {
  userName?: string;
  email?: string;
  connectedAt?: string;
}

interface KiteConnectionCardProps {
  brokerStatus?: BrokerStatusResponse | null;
  /** Page-level status fetch still in flight. Skeleton only — no spinner. */
  statusPending?: boolean;
  onHoldingsSynced?: OnHoldingsSynced;
  onConnectionChange?: OnConnectionChange;
}

/**
 * Kite broker connection card
 * @param brokerStatus - Optional: Pre-loaded broker status data (to avoid multiple API calls)
 * @param onHoldingsSynced - Callback when holdings are synced
 * @param onConnectionChange - Callback when connection status changes
 */
const KiteConnectionCard = ({
  brokerStatus = null,
  statusPending = false,
  onHoldingsSynced,
  onConnectionChange,
}: KiteConnectionCardProps) => {
  const brokerId: BrokerId = 'kite';
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [userInfo, setUserInfo] = useState<BrokerUserInfo | null>(null);
  const [hasNotifiedConnection, setHasNotifiedConnection] = useState(false);
  const [requiresReconnection, setRequiresReconnection] = useState(false);
  const isConnectingRef = useRef(false);
  const connectionStatusRef = useRef<ConnectionStatus>('disconnected');

  // Get broker configuration
  const brokerConfig = getBrokerConfig(brokerId);

  // Define updateStatusFromData before useEffect that uses it
  const updateStatusFromData = (status: BrokerStatusResponse, shouldNotify = false) => {
    // Don't override status if we're actively connecting during a reconnect scenario
    // This prevents race condition: when reconnect button is clicked (status is 'connected' but token expired),
    // we set status to 'connecting', but if brokerStatus prop updates (from parent refresh),
    // it would try to set status back to 'connected' because the API still shows connected
    // Only block if we're currently in 'connecting' state AND the flag is set (reconnect scenario)
    // For regular retry (status is 'error'), we don't set the flag, so updates work normally
    if (isConnectingRef.current && connectionStatusRef.current === 'connecting') {
      return;
    }

    // Parse the broker status response correctly for this specific broker
    const brokerData = status?.brokers?.[brokerId];
    const isConnected = brokerData?.connected || false;
    const lastSyncTime = brokerData?.lastSyncAt || null;

    const previousStatus = connectionStatus;
    const newStatus: ConnectionStatus = isConnected ? 'connected' : 'disconnected';
    connectionStatusRef.current = newStatus; // Update ref immediately
    setConnectionStatus(newStatus);
    setLastSync(lastSyncTime);

    // Store user info if connected
    if (isConnected && brokerData) {
      setUserInfo({
        userName: brokerData.userName,
        email: brokerData.email,
        connectedAt: brokerData.connectedAt
      });
      // Reset reconnection flag when successfully connected
      setRequiresReconnection(false);
    } else {
      setUserInfo(null);
    }

    setError(null);

    // Only notify parent if connection status actually changed and we're asked to notify
    const statusChanged = (previousStatus === 'disconnected' && isConnected) ||
                          (previousStatus === 'connected' && !isConnected);

    if (shouldNotify && statusChanged && onConnectionChange && !hasNotifiedConnection) {
      setHasNotifiedConnection(true);
      onConnectionChange(isConnected, brokerId);
      // Reset notification flag after a delay to allow future changes
      setTimeout(() => setHasNotifiedConnection(false), 1000);
    }
  };

  useEffect(() => {
    // ALWAYS use provided brokerStatus - never fetch independently
    if (brokerConfig && brokerStatus) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync prop → local status (pre-existing; conversion keep)
      updateStatusFromData(brokerStatus, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brokerStatus]);

  // Early return after all hooks are called
  if (!brokerConfig) {
    console.error(`Invalid broker ID: ${brokerId}`);
    return null;
  }

  if (statusPending) {
    return <ConnectionSkeletonRow label="Loading Kite connection" />;
  }

  const checkConnectionStatus = async () => {
    try {
      setIsLoading(true);
      const status = await brokerService.getBrokerStatus();
      if (status) {
        updateStatusFromData(status, true); // Notify on independent fetch
      }
    } catch (error: unknown) {
      console.error(`Failed to check ${brokerConfig.name} status:`, error);
      connectionStatusRef.current = 'disconnected';
      setConnectionStatus('disconnected');
      setUserInfo(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleConnect = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // ALWAYS set flag when starting any connection attempt (connect, retry, or reconnect)
      // This prevents updateStatusFromData from overriding our 'connecting' status
      // when brokerStatus prop updates during the OAuth flow
      isConnectingRef.current = true;

      // Reset reconnection flag if this was a reconnect scenario
      if (requiresReconnection) {
        setRequiresReconnection(false);
      }

      // Update status to 'connecting'
      connectionStatusRef.current = 'connecting';
      setConnectionStatus('connecting');

      // Call the appropriate broker auth method
      // Type-forced: questrade/wealthsimple cases removed (D2/P0); methods never existed on brokerService
      let authData;
      switch (brokerId) {
        case 'kite':
          authData = await brokerService.initiateKiteAuth();
          break;
        default: {
          const _exhaustive: never = brokerId;
          throw new Error(`Broker ${_exhaustive} not yet implemented`);
        }
      }

      if (authData?.authUrl) {
        // Redirect to broker OAuth page
        // Component will unmount on redirect, so no need to reset flag
        window.location.href = authData.authUrl;
      } else {
        throw new Error('No authentication URL received');
      }
    } catch (error: unknown) {
      console.error(`Failed to initiate ${brokerConfig.name} auth:`, error);
      setError(getErrorMessage(error, ''));
      connectionStatusRef.current = 'error';
      setConnectionStatus('error');
      setRequiresReconnection(false);
      isConnectingRef.current = false;
    } finally {
      setIsLoading(false);
      // Reset flag after a short delay to allow redirect or handle error
      setTimeout(() => {
        isConnectingRef.current = false;
      }, 100);
    }
  };

  const handleSyncHoldings = async () => {
    try {
      setIsSyncing(true);
      setError(null);
      setRequiresReconnection(false);

      // Call the appropriate broker sync method
      // Type-forced: questrade/wealthsimple cases removed (D2/P0)
      let syncData;
      switch (brokerId) {
        case 'kite':
          syncData = await brokerService.syncKiteHoldings();
          break;
        default: {
          const _exhaustive: never = brokerId;
          throw new Error(`Sync not implemented for ${_exhaustive}`);
        }
      }

      if (syncData?.success) {
        setLastSync(new Date().toISOString());

        // Calculate holdings count
        const holdingsCount = syncData.holdings ? (Array.isArray(syncData.holdings) ? syncData.holdings.length : syncData.holdingsSynced || 0) : 0;

        // Create syncResult object
        const syncResult: SyncResult = {
          holdingsSynced: holdingsCount,
          message: syncData.message || (holdingsCount > 0 ? `Synced ${holdingsCount} holding(s)` : 'No holdings found'),
          holdings: syncData.holdings
        };

        onHoldingsSynced?.(syncData.holdings, brokerId, syncResult);
        setError(null);
        setRequiresReconnection(false);
      } else {
        throw new Error(syncData?.message || 'Failed to sync holdings');
      }
    } catch (error: unknown) {
      console.error(`Failed to sync ${brokerConfig.name} holdings:`, error);

      // Check if error indicates reconnection is required
      if (isApiError(error) && error.details?.requiresReconnection) {
        setRequiresReconnection(true);
        setError(error.message || 'Access token expired. Please reconnect your account.');
      } else {
        setError(getErrorMessage(error, ''));
        setRequiresReconnection(false);
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Call the appropriate broker disconnect method
      // Type-forced: questrade/wealthsimple cases removed (D2/P0)
      switch (brokerId) {
        case 'kite':
          await brokerService.disconnectKite();
          break;
        default: {
          const _exhaustive: never = brokerId;
          throw new Error(`Disconnect not implemented for ${_exhaustive}`);
        }
      }

      connectionStatusRef.current = 'disconnected';
      setConnectionStatus('disconnected');
      setLastSync(null);
      setUserInfo(null);
      onConnectionChange?.(false, brokerId);
      setError(null);
    } catch (error: unknown) {
      console.error(`Failed to disconnect ${brokerConfig.name}:`, error);
      setError(getErrorMessage(error, ''));
    } finally {
      setIsLoading(false);
    }
  };

  // Never connected: no row (Zerodha is offered in Add connection). A link that
  // existed and was disconnected keeps its row, so the user knows it was there.
  const everConnected = Boolean(brokerStatus?.brokers?.[brokerId]);
  if (!everConnected && connectionStatus === 'disconnected') {
    return null;
  }

  const needsUser = connectionStatus === 'error' || requiresReconnection;
  const rowStatus: ConnectionRowStatus = needsUser
    ? 'attention'
    : connectionStatus === 'connected'
      ? 'connected'
      : connectionStatus === 'connecting'
        ? 'connecting'
        : 'not-connected';
  const comingSoon = brokerConfig.status === 'coming_soon';
  const disconnectedAt = brokerStatus?.brokers?.[brokerId]?.disconnectedAt ?? null;
  const spinner = <AppIcon name="spinner" size={14} className="animate-spin" />;

  return (
    <ConnectionRow
      testId="kite-row"
      name={brokerConfig.provider.replace(/ Trading Platform$/, '')}
      via={brokerConfig.name}
      accounts={userInfo?.userName}
      accountCount={connectionStatus === 'connected' ? 1 : undefined}
      lastSynced={<SyncedAgo iso={lastSync} />}
      lastSyncedAt={lastSync}
      status={rowStatus}
      statusLabel={
        requiresReconnection
          ? 'Reconnect needed'
          : connectionStatus === 'error'
            ? 'Connection error'
            : connectionStatus === 'disconnected'
              ? 'Disconnected'
              : undefined
      }
      action={
        (needsUser || connectionStatus === 'disconnected') && !comingSoon
          ? { label: 'Reconnect', onClick: () => void handleConnect(), loading: isLoading }
          : undefined
      }
      defaultOpen={needsUser}
    >
      {error && <ErrorNote error={error} shrinkIcon />}

      {connectionStatus === 'connected' && userInfo ? (
        <dl className="mb-4 space-y-1 text-sm">
          <div className="flex gap-2">
            <dt className="text-cp-muted">Account:</dt>
            <dd className="text-cp-text">
              {userInfo.userName}
              {userInfo.email ? <span className="text-cp-muted"> · {userInfo.email}</span> : null}
            </dd>
          </div>
          {userInfo.connectedAt ? (
            <div className="flex gap-2">
              <dt className="text-cp-muted">Connected:</dt>
              <dd className="text-cp-text">{new Date(userInfo.connectedAt).toLocaleString()}</dd>
            </div>
          ) : null}
          {lastSync ? (
            <div className="flex gap-2">
              <dt className="text-cp-muted">Last synced:</dt>
              <dd className="text-cp-text">{new Date(lastSync).toLocaleString()}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {connectionStatus === 'disconnected' ? (
        <p className="mb-3 text-sm text-cp-muted">
          {comingSoon
            ? `Support for ${brokerConfig.displayName} is coming soon.`
            : `Disconnected${disconnectedAt ? ` on ${new Date(disconnectedAt).toLocaleDateString()}` : ''}. Reconnect to sync your Indian holdings again.`}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {connectionStatus === 'disconnected' && (
          <Button
            type="button"
            size="sm"
            disabled={isLoading || comingSoon}
            icon={isLoading ? spinner : <AppIcon name="external" size={14} />}
            onClick={() => void handleConnect()}
          >
            {comingSoon ? `${brokerConfig.displayName} - Coming Soon` : `Reconnect ${brokerConfig.displayName}`}
          </Button>
        )}

        {connectionStatus === 'connected' &&
          (requiresReconnection ? (
            <Button
              type="button"
              size="sm"
              disabled={isLoading}
              icon={isLoading ? spinner : <AppIcon name="external" size={14} />}
              onClick={() => void handleConnect()}
            >
              {isLoading ? 'Reconnecting...' : 'Reconnect'}
            </Button>
          ) : (
            <>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={isSyncing}
                icon={isSyncing ? spinner : <AppIcon name="sync" size={14} />}
                onClick={() => void handleSyncHoldings()}
              >
                {isSyncing ? 'Syncing...' : 'Sync Holdings'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-cp-loss"
                disabled={isLoading}
                icon={isLoading ? spinner : <AppIcon name="trash" size={14} />}
                onClick={() => void handleDisconnect()}
              >
                Disconnect
              </Button>
            </>
          ))}

        {connectionStatus === 'error' && (
          <>
            <Button
              type="button"
              size="sm"
              disabled={isLoading}
              icon={isLoading ? spinner : <AppIcon name="external" size={14} />}
              onClick={() => void handleConnect()}
            >
              Retry Connection
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={isLoading}
              icon={isLoading ? spinner : <AppIcon name="sync" size={14} />}
              onClick={() => void checkConnectionStatus()}
            >
              Check Status
            </Button>
          </>
        )}
      </div>
    </ConnectionRow>
  );
};

export default KiteConnectionCard;
