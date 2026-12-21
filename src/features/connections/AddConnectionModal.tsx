import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { AppIcon, type AppIconName } from '@/design/Icons';
import PlaidLink from '@/features/brokers/PlaidLink';
import { ConnectCardButton } from '@/features/spending/ConnectCardButton';
import { GmailConnectPanel } from '@/features/gmail/GmailConnectPanel';
import type { StatementBankChoice } from '@/features/gmail/StatementImportModal';
import { QuestradeConnectPanel } from '@/features/questrade/QuestradeConnectPanel';
import { brokerService } from '@/services/broker';
import { GROUP_LABEL, searchCatalog, statementBanks, type CatalogEntry, type CatalogGroup } from './catalog';
import { useCatalog } from './useCatalog';
import SecurityAvatar from '@/components/ui/SecurityAvatar';

interface AddConnectionModalProps {
  open: boolean;
  onClose: () => void;
  /** A connection finished; the page reloads its lists. */
  onConnected: (message?: string) => void;
  /** Open straight on the Gmail bank-alerts step (Reconnect). */
  initialView?: 'choose' | 'gmail';
  /** Open the statement import for this bank (the page owns that dialog). */
  onImportStatement?: (bank: StatementBankChoice) => void;
}

type View =
  | { kind: 'pick' }
  | { kind: 'other' }
  | { kind: 'plan'; entry: CatalogEntry }
  | { kind: 'gmail'; entry: CatalogEntry | null };

const GROUPS: CatalogGroup[] = ['ca-banks', 'in-banks', 'brokers'];

/** A custom "not listed" entry, routed by what the user says it is. */
function customEntry(name: string, kind: 'spending' | 'investments'): CatalogEntry {
  return {
    id: `custom-${kind}`,
    name: name.trim() || (kind === 'spending' ? 'Your bank' : 'Your brokerage'),
    group: kind === 'spending' ? 'ca-banks' : 'brokers',
    method: kind === 'spending' ? 'plaid-spending' : 'plaid-investments',
  };
}

function StepRow({
  n,
  icon,
  title,
  children,
  action,
}: {
  n: number;
  icon: AppIconName;
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-3 rounded-cp border border-cp-border p-4 sm:flex-row sm:items-center">
      <div className="flex items-center gap-3 sm:w-auto">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-cp-border text-xs text-cp-muted">
          {n}
        </span>
        <AppIcon name={icon} size={18} className="text-cp-muted" />
      </div>
      <div className="min-w-0 flex-1">
        <h4 className="text-[15px] font-medium text-cp-text">{title}</h4>
        <p className="mt-0.5 text-sm leading-relaxed text-cp-muted">{children}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </li>
  );
}

/**
 * One "Add connection" flow: the user says WHAT they want to connect and the
 * app picks HOW. Plaid first for everything Plaid lists; statements + alerts +
 * iPhone (or Questrade's API) only after Plaid fails. See catalog.ts.
 */
export function AddConnectionModal({
  open,
  onClose,
  onConnected,
  initialView = 'choose',
  onImportStatement,
}: AddConnectionModalProps) {
  const [view, setView] = useState<View>(initialView === 'gmail' ? { kind: 'gmail', entry: null } : { kind: 'pick' });
  const [query, setQuery] = useState('');
  const [otherName, setOtherName] = useState('');
  const [plaidStarted, setPlaidStarted] = useState(false);
  const [plaidMissed, setPlaidMissed] = useState<null | 'failed' | 'closed'>(null);
  const [kiteBusy, setKiteBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const catalog = useCatalog(open);
  const results = useMemo(() => searchCatalog(query, catalog.entries), [query, catalog.entries]);

  const resetPlan = () => {
    setPlaidStarted(false);
    setPlaidMissed(null);
    setError(null);
  };

  const close = () => {
    resetPlan();
    setQuery('');
    setOtherName('');
    setView({ kind: 'pick' });
    onClose();
  };

  const done = (message?: string) => {
    onConnected(message);
    close();
  };

  const choose = (entry: CatalogEntry) => {
    resetPlan();
    setView({ kind: 'plan', entry });
  };

  const startKite = async () => {
    setError(null);
    setKiteBusy(true);
    try {
      const auth = await brokerService.initiateKiteAuth();
      if (!auth?.authUrl) throw new Error('no auth url');
      window.location.href = auth.authUrl;
    } catch {
      setError("Couldn't start the Zerodha sign-in. Try again in a moment.");
      setKiteBusy(false);
    }
  };

  const importStatement = (entry: CatalogEntry) => {
    const bank: StatementBankChoice = statementBanks([entry]).length ? entry.id : 'other';
    close();
    onImportStatement?.(bank);
  };

  const backToPick = (
    <button
      type="button"
      onClick={() => {
        resetPlan();
        setView({ kind: 'pick' });
      }}
      className="mb-3 text-sm text-cp-muted underline-offset-2 hover:text-cp-text hover:underline"
    >
      ← Choose something else
    </button>
  );

  /** Statement + alerts + iPhone: for banks Plaid can't link, and as Plaid's fallback. */
  const alertSteps = (entry: CatalogEntry, startAt = 1) => {
    const indian = entry.group === 'in-banks';
    return (
      <ol className="space-y-3" data-testid="alert-steps">
        <StepRow
          n={startAt}
          icon="csv"
          title="Import past transactions"
          action={
            <Button type="button" size="sm" variant="secondary" onClick={() => importStatement(entry)}>
              Import statement
            </Button>
          }
        >
          {entry.statementProfile || entry.statementSteps?.length
            ? `Download a CSV from ${entry.name}'s website. We'll show you where, then read it in your browser.`
            : 'Upload a CSV or PDF statement from your bank. Fills in history.'}
        </StepRow>
        <StepRow
          n={startAt + 1}
          icon="mail"
          title="Keep up with alert emails"
          action={
            <Button type="button" size="sm" variant="secondary" onClick={() => setView({ kind: 'gmail', entry })}>
              Set up Gmail
            </Button>
          }
        >
          {`New purchases arrive from ${entry.name}'s alert emails within about 10 minutes. Turn on transaction alerts in the bank's app first.`}
        </StepRow>
        <StepRow
          n={startAt + 2}
          icon="wallet"
          title={indian ? 'Bank text alerts on iPhone (optional)' : 'Apple Pay taps on iPhone (optional)'}
          action={
            <Link to="/settings#iphone" onClick={close} className="text-sm font-medium text-cp-accent underline underline-offset-2">
              Set up
            </Link>
          }
        >
          {indian
            ? 'An Apple Shortcut forwards your bank text alerts as they arrive.'
            : 'An Apple Shortcut sends each Apple Pay purchase within seconds. Counted once when the email or statement arrives.'}
        </StepRow>
      </ol>
    );
  };

  const plan = (entry: CatalogEntry) => {
    switch (entry.method) {
      case 'plaid-investments':
        return (
          <div className="space-y-4">
            <p className="text-sm text-cp-muted">
              Connects through Plaid: search for {entry.name} and sign in on its own page. Holdings show on Holdings and
              Overview.
            </p>
            {plaidStarted ? (
              <div className="rounded-cp border border-cp-border bg-cp-canvas p-4">
                <PlaidLink
                  onSuccess={() => done(`${entry.name} connected.`)}
                  onExit={(err) => {
                    setPlaidStarted(false);
                    setPlaidMissed(err ? 'failed' : 'closed');
                  }}
                />
              </div>
            ) : (
              <Button type="button" size="sm" icon={<AppIcon name="plus" size={16} />} onClick={() => setPlaidStarted(true)}>
                Connect {entry.name}
              </Button>
            )}
            {plaidMissed ? (
              <div data-testid="plaid-fallback">
                <p className="mb-3 text-sm text-cp-text" role="status">
                  {plaidMissed === 'failed' ? `Plaid couldn't connect ${entry.name}.` : `Didn't find ${entry.name} in Plaid?`}{' '}
                  {entry.fallback === 'questrade'
                    ? "Connect with Questrade's own API instead:"
                    : 'Try again, or add the holdings by hand on Holdings.'}
                </p>
                {entry.fallback === 'questrade' ? (
                  <QuestradeConnectPanel
                    onConnected={(r) => done(`Questrade connected: ${r.holdings} holding(s) from ${r.accounts} account(s).`)}
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        );
      case 'plaid-spending': {
        const showFallback = plaidMissed !== null;
        return (
          <div className="space-y-4">
            <ol className="space-y-3">
              <StepRow
                n={1}
                icon="bank"
                title={`Connect ${entry.name}`}
                action={
                  <ConnectCardButton
                    label="Connect"
                    onConnected={() => done(`${entry.name} connected.`)}
                    onNotConnected={(failed) => setPlaidMissed(failed ? 'failed' : 'closed')}
                  />
                }
              >
                Through Plaid: search for {entry.name} and sign in on its own page. Cards, chequing and savings feed
                Spending; transfers and card payments aren't counted.
              </StepRow>
            </ol>
            {showFallback ? (
              <div data-testid="plaid-fallback">
                <p className="mb-3 text-sm text-cp-text" role="status">
                  {plaidMissed === 'failed'
                    ? `Plaid couldn't connect ${entry.name}. These work instead:`
                    : `Didn't find ${entry.name} in Plaid? These work instead:`}
                </p>
                {alertSteps(entry, 2)}
              </div>
            ) : null}
          </div>
        );
      }
      case 'alerts':
        return alertSteps(entry);
      case 'kite':
        return (
          <div className="space-y-3">
            <p className="text-sm text-cp-muted">Indian stocks and funds through Kite. You'll sign in on Zerodha's page.</p>
            <Button type="button" size="sm" loading={kiteBusy} icon={<AppIcon name="plus" size={16} />} onClick={() => void startKite()}>
              Continue to Zerodha
            </Button>
          </div>
        );
    }
  };

  return (
    <Modal open={open} onClose={close}>
      <div
        className="max-h-[calc(100vh-2rem)] w-[min(640px,calc(100vw-2rem))] overflow-y-auto rounded-cp-md border border-cp-border bg-cp-card p-6"
        aria-labelledby="add-connection-title"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="add-connection-title" className="text-xl font-medium tracking-tight text-cp-text">
              {view.kind === 'plan' ? view.entry.name : 'Add a connection'}
            </h2>
            <p className="mt-1 text-sm text-cp-muted">
              {view.kind === 'plan'
                ? (view.entry.hint ?? 'Read-only. You sign in on their own page; we never see your password.')
                : 'Pick your bank, card or broker. CapitalPulse picks the best way to connect it.'}
            </p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="text-cp-muted transition-colors hover:text-cp-text">
            <AppIcon name="close" size={18} />
          </button>
        </div>

        {view.kind === 'gmail' ? (
          <GmailConnectPanel
            preselect={view.entry?.gmailBank ? [view.entry.gmailBank] : undefined}
            onBack={() => {
              if (view.entry) setView({ kind: 'plan', entry: view.entry });
              else if (initialView === 'gmail') close();
              else setView({ kind: 'pick' });
            }}
          />
        ) : view.kind === 'plan' ? (
          <div data-testid={`plan-${view.entry.method}`}>
            {backToPick}
            {plan(view.entry)}
          </div>
        ) : view.kind === 'other' ? (
          <div className="space-y-4" data-testid="other-view">
            {backToPick}
            <label className="flex flex-col gap-1 text-sm text-cp-muted">
              Name (optional)
              <input
                value={otherName}
                onChange={(e) => setOtherName(e.target.value)}
                maxLength={60}
                className="rounded-cp border border-cp-border bg-cp-canvas px-3 py-2 text-sm text-cp-text"
              />
            </label>
            <p className="text-sm text-cp-text">What is it?</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button type="button" variant="secondary" onClick={() => choose(customEntry(otherName, 'spending'))}>
                A bank account or card
              </Button>
              <Button type="button" variant="secondary" onClick={() => choose(customEntry(otherName, 'investments'))}>
                An investment account
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <label className="relative block">
              <span className="sr-only">Search banks and brokers</span>
              <AppIcon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cp-muted" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search, e.g. RBC, Wealthsimple, HDFC"
                className="w-full rounded-cp border border-cp-border bg-cp-canvas py-2 pl-9 pr-3 text-sm text-cp-text focus:border-cp-accent focus:outline-none"
              />
            </label>
            <div className="mt-4 space-y-5" data-testid="catalog">
              {GROUPS.map((g) => {
                const items = results.filter((e) => e.group === g);
                if (items.length === 0) return null;
                return (
                  <section key={g} aria-label={GROUP_LABEL[g]}>
                    <h3 className="mb-2 text-[13px] font-medium text-cp-muted">{GROUP_LABEL[g]}</h3>
                    <ul className="flex flex-wrap gap-2">
                      {items.map((e) => (
                        <li key={e.id}>
                          <button
                            type="button"
                            onClick={() => choose(e)}
                            className="flex items-center gap-2 rounded-cp border border-cp-border py-1.5 pl-1.5 pr-3 text-sm text-cp-text transition-colors hover:border-cp-accent"
                          >
                            <SecurityAvatar symbol={e.name} logoUrl={e.logoUrl} className="!h-7 !w-7 !rounded-md" />
                            {e.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
              {catalog.loading ? (
                <p role="status" className="flex items-center gap-2 text-sm text-cp-muted">
                  <AppIcon name="spinner" size={16} className="animate-spin" /> Loading banks and brokers…
                </p>
              ) : catalog.error ? (
                <p role="alert" className="text-sm text-cp-muted">
                  Couldn't load the list.{' '}
                  <button type="button" onClick={catalog.retry} className="font-medium text-cp-accent underline underline-offset-2">
                    Try again
                  </button>{' '}
                  or use “Not listed” below.
                </p>
              ) : results.length === 0 ? (
                <p className="text-sm text-cp-muted">No match for “{query}”.</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => {
                setOtherName(query);
                setView({ kind: 'other' });
              }}
              className="mt-5 text-sm font-medium text-cp-accent underline underline-offset-2"
            >
              Not listed? Connect another bank or broker
            </button>
            {catalog.entries.length ? (
              <p className="mt-2 text-xs text-cp-muted">{catalog.entries.length} banks and brokers listed. Read-only everywhere.</p>
            ) : null}
          </div>
        )}

        {error ? (
          <p role="alert" className="mt-3 text-sm text-cp-loss">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
