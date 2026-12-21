import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageShell } from '@/design/PageShell';
import { AppIcon } from '@/design/Icons';
import { Button } from '@/components/ui/Button';
import { env } from '@/config/env';
import { getErrorMessage } from '@/lib/api/errors';
import { brokerService } from '@/services/broker';
import { spendingService } from '@/services/spending';
import KiteConnectionCard from '@/features/brokers/KiteConnectionCard';
import PlaidInstitutions from '@/features/brokers/PlaidInstitutions';
import { holdingsSyncedCount } from '@/features/brokers/holdingsSyncedCount';
import { ConnectionTable } from '@/features/connections/ConnectionTable';
import { AddConnectionModal } from '@/features/connections/AddConnectionModal';
import { GmailSpendingCard } from '@/features/gmail/GmailSpendingCard';
import { StatementImportModal, type StatementBankChoice } from '@/features/gmail/StatementImportModal';
import { QuestradeCard } from '@/features/questrade/QuestradeCard';
import { CasCard } from '@/features/cas/CasCard';
import { PlaidOAuthResume, type PlaidOAuthResult } from '@/features/connections/PlaidOAuthResume';
import { OAUTH_STATE_PARAM, isPlaidOAuthReturn } from '@/features/connections/plaidOAuth';
import type { BrokerStatusResponse, OnHoldingsSynced } from '@/types/broker';

function Bucket({
  id,
  title,
  feeds,
  actions,
  children,
}: {
  id: string;
  title: string;
  feeds: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-title`} data-testid={`bucket-${id}`} className="mb-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id={`${id}-title`} className="text-xl font-medium tracking-tight text-cp-text">
            {title}
          </h2>
          <p className="mt-1 text-sm text-cp-muted">{feeds}</p>
        </div>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * Every account CapitalPulse reads from, in one place. A link is bucketed by
 * what it is: investment accounts feed Holdings; bank accounts and cards feed Spending.
 */
export default function ConnectionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [brokerStatus, setBrokerStatus] = useState<BrokerStatusResponse | null>(null);
  const [statusPending, setStatusPending] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncingCards, setSyncingCards] = useState(false);
  const [syncingHoldings, setSyncingHoldings] = useState(false);
  const addParam = searchParams.get('add');
  const addOpen = addParam !== null;
  const [importOpen, setImportOpen] = useState(false);
  const [importBank, setImportBank] = useState<StatementBankChoice | undefined>(undefined);
  const [gmailNotice] = useState(() =>
    searchParams.get('gmail') === 'connected'
      ? 'Gmail connected. New bank alerts show up within about 10 minutes; past emails are read in the background.'
      : null,
  );
  const oauthReturn = isPlaidOAuthReturn(searchParams);

  const loadBrokerStatus = useCallback(async () => {
    setStatusPending(true);
    try {
      const status = await brokerService.getBrokerStatus();
      setBrokerStatus(status ?? { brokers: {} });
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to load your connections'));
      setBrokerStatus({ brokers: {} });
    } finally {
      setStatusPending(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      await loadBrokerStatus();
    })();
  }, [loadBrokerStatus]);

  const refresh = () => {
    setError(null);
    setRefreshKey((k) => k + 1);
    void loadBrokerStatus();
  };

  const setAddOpen = (open: boolean, view: 'choose' | 'gmail' = 'choose') => {
    const next = new URLSearchParams(searchParams);
    if (open) next.set('add', view === 'gmail' ? 'gmail' : '1');
    else next.delete('add');
    next.delete('gmail');
    setSearchParams(next, { replace: true });
  };

  // Back from a bank's own sign-in page (phones): drop the Plaid params, then reload the lists.
  const handleOAuthDone = useCallback(
    (result: PlaidOAuthResult) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete(OAUTH_STATE_PARAM);
          next.delete('add');
          return next;
        },
        { replace: true },
      );
      if (result.message) {
        if (result.ok) setNotice(result.message);
        else setError(result.message);
      }
      if (result.ok) {
        setRefreshKey((k) => k + 1);
        void loadBrokerStatus();
      }
    },
    [setSearchParams, loadBrokerStatus],
  );

  const handleHoldingsSynced: OnHoldingsSynced = (_holdings, _source, result) => {
    void _holdings;
    void _source;
    if (!result) return;
    setNotice(
      result.holdingsSynced > 0
        ? `Synced ${result.holdingsSynced} holding(s).`
        : result.message || 'Sync finished. Check Holdings for updates.',
    );
    void loadBrokerStatus();
  };

  // Every Plaid brokerage at once; Kite and Questrade sync from their own rows.
  const syncAllHoldings = async () => {
    setSyncingHoldings(true);
    setNotice(null);
    try {
      const res = await brokerService.syncAllPlaidHoldings();
      if (!res?.success) throw new Error(res?.message);
      const count = holdingsSyncedCount(res);
      setNotice(count > 0 ? `Synced ${count} holding(s).` : res.message || 'Sync finished. Check Holdings for updates.');
      setRefreshKey((k) => k + 1);
    } catch {
      setNotice("The holdings sync didn't finish. Try again in a minute.");
    } finally {
      setSyncingHoldings(false);
    }
  };

  const syncCards = async () => {
    setSyncingCards(true);
    setNotice(null);
    try {
      const res = await spendingService.syncSpendingTransactions();
      setNotice(`Transactions synced: ${res.added} new, ${res.modified} updated, ${res.removed} removed.`);
    } catch {
      setNotice("The sync didn't finish. Your bank may be slow; try again later.");
    } finally {
      setSyncingCards(false);
    }
  };

  return (
    <PageShell
      title="Connections"
      description="Every brokerage, bank and card you've linked. Investment accounts feed Holdings; bank accounts and credit cards feed Spending."
      actions={
        <>
          {env.plaidEnv === 'sandbox' && (
            <span
              title="Plaid is in test mode: connections use Plaid's demo institutions, not real accounts."
              className="rounded-md border border-cp-border bg-cp-canvas px-2.5 py-1 text-[11px] font-medium tracking-wide text-cp-muted"
            >
              SANDBOX MODE
            </span>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={statusPending}
            icon={<AppIcon name="sync" size={16} className={statusPending ? 'animate-spin' : ''} />}
            onClick={refresh}
          >
            Refresh
          </Button>
          <Button
            type="button"
            size="sm"
            icon={<AppIcon name="plus" size={16} />}
            onClick={() => setAddOpen(true)}
          >
            Add connection
          </Button>
        </>
      }
    >
      {oauthReturn ? <PlaidOAuthResume onDone={handleOAuthDone} /> : null}

      {gmailNotice && searchParams.get('gmail') === 'connected' ? (
        <div className="mb-6 rounded-cp-md border border-cp-border bg-cp-canvas p-4" role="status">
          <p className="text-sm font-medium text-cp-text">{gmailNotice}</p>
        </div>
      ) : null}

      {notice ? (
        <div className="mb-6 flex items-start gap-3 rounded-cp-md border border-cp-border bg-cp-canvas p-4" role="status">
          <p className="flex-1 text-sm font-medium text-cp-text">{notice}</p>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xl leading-none text-cp-muted transition-opacity hover:opacity-100"
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="mb-6 rounded-cp-md border border-cp-border bg-cp-canvas p-4">
          <p className="text-sm font-medium text-cp-loss">{error}</p>
        </div>
      ) : null}

      {env.plaidEnv === 'sandbox' && (
        <p className="mb-8 text-sm leading-relaxed text-cp-muted" data-testid="plaid-sandbox-note">
          Plaid is in test mode, so it connects to Plaid's demo banks, not your real accounts. Sign in
          with <code className="text-cp-text">custom_user</code> /{' '}
          <code className="text-cp-text">pass_good</code> to try it.
        </p>
      )}

      <Bucket
        id="investments"
        title="Investments"
        feeds="Feeds Holdings and Overview. Click a row for its accounts and actions."
        actions={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={syncingHoldings}
            icon={<AppIcon name="sync" size={16} />}
            onClick={() => void syncAllHoldings()}
          >
            Sync holdings
          </Button>
        }
      >
        <ConnectionTable
          label="Investment connections"
          emptyHint='No investment accounts yet. Use "Add connection" and pick your broker, for example Wealthsimple or Zerodha.'
        >
          <PlaidInstitutions
            purpose="investments"
            refreshTrigger={refreshKey}
            onHoldingsSynced={handleHoldingsSynced}
            onAddConnection={() => setAddOpen(true)}
          />
          <QuestradeCard refreshTrigger={refreshKey} onChanged={(m) => setNotice(m)} />
          <KiteConnectionCard
            brokerStatus={brokerStatus}
            statusPending={statusPending}
            onHoldingsSynced={handleHoldingsSynced}
            onConnectionChange={(connected) => {
              if (connected) void loadBrokerStatus();
            }}
          />
          <CasCard refreshTrigger={refreshKey} onChanged={(m) => setNotice(m)} />
        </ConnectionTable>
      </Bucket>

      <Bucket
        id="spending"
        title="Spending"
        feeds={
          <>
            Feeds the{' '}
            <Link to="/spending" className="text-cp-accent underline underline-offset-2">
              Spending dashboard
            </Link>
            . Transfers and card payments are left out of the totals.
          </>
        }
        actions={
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon={<AppIcon name="file" size={16} />}
              onClick={() => {
                setImportBank(undefined);
                setImportOpen(true);
              }}
            >
              Import statement
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={syncingCards}
              icon={<AppIcon name="sync" size={16} />}
              onClick={() => void syncCards()}
            >
              Sync transactions
            </Button>
          </>
        }
      >
        <ConnectionTable
          label="Spending connections"
          emptyHint='No banks or cards yet. Use "Add connection" and pick your bank or card.'
        >
          <PlaidInstitutions purpose="spending" refreshTrigger={refreshKey} onAddConnection={() => setAddOpen(true)} />
          <GmailSpendingCard refreshTrigger={refreshKey} onReconnect={() => setAddOpen(true, 'gmail')} />
        </ConnectionTable>
      </Bucket>

      <AddConnectionModal
        key={addParam ?? 'closed'}
        open={addOpen}
        initialView={addParam === 'gmail' ? 'gmail' : 'choose'}
        onClose={() => setAddOpen(false)}
        onConnected={(message) => {
          if (message) setNotice(message);
          refresh();
        }}
        onImportStatement={(bank) => {
          setImportBank(bank);
          setImportOpen(true);
        }}
      />

      <StatementImportModal
        key={importBank ?? 'any'}
        open={importOpen}
        initialBank={importBank}
        onClose={() => setImportOpen(false)}
        onImported={(r) => setNotice(`Statement imported: ${r.imported} transaction(s).`)}
      />
    </PageShell>
  );
}
