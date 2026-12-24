/**
 * BrokerId matches live BROKER_CONFIGS after D2 (questrade/wealthsimple removed in P0).
 * §5.6 listed those ids; dropped here so `satisfies Record<BrokerId, BrokerConfig>` holds.
 */
export type BrokerId = 'kite' | 'plaid';
export type BrokerAvailability = 'active' | 'beta' | 'coming_soon';
export interface BrokerConfig {
  id: BrokerId;
  name: string;
  displayName: string;
  provider: string;
  country: string;
  logo: string;
  colors: {
    primary: string;
    primaryHover: string;
    statusBg: string;
    statusBorder: string;
    statusText: string;
  };
  features: string[];
  status: BrokerAvailability;
}
export interface BrokerConnectionInfo {
  connected: boolean;
  lastSyncAt?: string | null;
  userName?: string;
  email?: string;
  connectedAt?: string;
  /** Set when the user disconnected; the record stays so the row stays. */
  disconnectedAt?: string | null;
}
export interface BrokerStatusResponse {
  brokers?: Partial<Record<BrokerId, BrokerConnectionInfo>>;
}
export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';
export interface KiteAuthResponse {
  authUrl?: string;
}
export interface SuccessResponse {
  success: boolean;
  message?: string;
}
export interface HoldingsSyncResponse extends SuccessResponse {
  /** array OR something else — code narrows with Array.isArray */
  holdings?: unknown;
  holdingsSynced?: number;
  /** sync_holdings: per-item result */
  sync?: { holdingsSynced?: number };
  /** sync_all: total across institutions */
  total_holdings_synced?: number;
  /** sync_all: institutions that were not updated. `success` is false when none was. */
  items_failed?: number;
  failed?: { institution: string; needsLogin?: boolean }[];
  data?: { totalHoldings?: number; holdings?: unknown[] };
}

export interface SyncResult {
  holdingsSynced: number;
  message: string;
  holdings?: unknown;
}
export type OnHoldingsSynced = (holdings: unknown, source: string, result?: SyncResult) => void;
export type OnConnectionChange = (isConnected: boolean, brokerId: BrokerId) => void;
export interface PlaidLinkTokenResponse {
  link_token?: string;
}
export interface PlaidAccount {
  name?: string;
  official_name?: string;
  account_name?: string;
  accountName?: string;
  display_name?: string;
  type?: string;
  account_type?: string;
  accountType?: string;
  subtype?: string;
  mask?: string;
}
/** What a Plaid link feeds: Holdings ('investments') or the Spending dashboard ('spending'). */
export type ConnectionPurpose = 'investments' | 'spending';

export interface PlaidInstitution {
  item_id: string;
  institution_name: string;
  /** Sent by the backend from Dec 2026; older responses omit it (= investments). */
  purpose?: ConnectionPurpose;
  /** Backend sends last_synced; last_sync kept for older responses. */
  last_synced?: string | null;
  last_sync?: string | null;
  /** active, error or login_required. */
  status?: string | null;
  accounts?: PlaidAccount[];
}
/** A Plaid link the user disconnected (backend migration 017): name and dates only. */
export interface DisconnectedPlaidLink {
  ref: string;
  institution_name: string;
  purpose: ConnectionPurpose;
  connected_at?: string | null;
  disconnected_at: string;
}
export interface PlaidInstitutionsResponse {
  institutions?: PlaidInstitution[];
  /** Older backends omit it. */
  disconnected?: DisconnectedPlaidLink[];
}
