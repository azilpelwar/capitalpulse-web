import { useState, type ReactNode } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { AppIcon, type AppIconName } from '@/design/Icons';
import PlaidLink from '@/features/brokers/PlaidLink';
import { ConnectCardButton } from '@/features/spending/ConnectCardButton';
import { GmailConnectPanel } from '@/features/gmail/GmailConnectPanel';
import { brokerService } from '@/services/broker';

interface AddConnectionModalProps {
  open: boolean;
  onClose: () => void;
  /** A Plaid link finished; the page reloads its lists. */
  onConnected: () => void;
  /** Open straight on the Gmail bank-alerts step (Reconnect). */
  initialView?: 'choose' | 'gmail';
}

function Option({
  icon,
  title,
  bucket,
  description,
  action,
}: {
  icon: AppIconName;
  title: string;
  bucket: string;
  description: string;
  action: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-3 rounded-cp border border-cp-border p-4 sm:flex-row sm:items-center">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-cp border border-cp-border bg-cp-canvas">
        <AppIcon name={icon} size={18} className="text-cp-muted" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[15px] font-medium text-cp-text">{title}</h3>
          <span className="rounded-md border border-cp-border px-1.5 py-0.5 text-[11px] text-cp-muted">
            {bucket}
          </span>
        </div>
        <p className="mt-1 text-sm leading-relaxed text-cp-muted">{description}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </li>
  );
}

/**
 * One place to add any connection. What you pick decides the bucket:
 * investment accounts feed Holdings; bank accounts and credit cards feed Spending.
 */
export function AddConnectionModal({ open, onClose, onConnected, initialView = 'choose' }: AddConnectionModalProps) {
  const [linkingInvestments, setLinkingInvestments] = useState(false);
  const [gmailOpen, setGmailOpen] = useState(false);
  const [plaidMissed, setPlaidMissed] = useState<null | 'failed' | 'closed'>(null);
  const showGmail = gmailOpen || initialView === 'gmail';
  const [kiteBusy, setKiteBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setLinkingInvestments(false);
    setGmailOpen(false);
    setPlaidMissed(null);
    setError(null);
    onClose();
  };

  const done = () => {
    setLinkingInvestments(false);
    onConnected();
    close();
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

  return (
    <Modal open={open} onClose={close}>
      <div
        className="w-[min(640px,calc(100vw-2rem))] rounded-cp-md border border-cp-border bg-cp-card p-6"
        aria-labelledby="add-connection-title"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="add-connection-title" className="text-xl font-medium tracking-tight text-cp-text">
              Add a connection
            </h2>
            <p className="mt-1 text-sm text-cp-muted">
              Read-only. You sign in on your bank's or broker's own page; we never see your password.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="text-cp-muted transition-colors hover:text-cp-text"
          >
            <AppIcon name="close" size={18} />
          </button>
        </div>

        {showGmail ? (
          <GmailConnectPanel
            onBack={() => {
              setGmailOpen(false);
              if (initialView === 'gmail') close();
            }}
          />
        ) : linkingInvestments ? (
          <div className="rounded-cp border border-cp-border bg-cp-canvas p-4">
            <PlaidLink
              onSuccess={done}
              onExit={() => setLinkingInvestments(false)}
            />
          </div>
        ) : (
          <ul className="space-y-3">
            <Option
              icon="holdings"
              title="Investment account"
              bucket="Investments"
              description="US and Canadian brokerages through Plaid (for example Wealthsimple, Questrade, RBC Direct Investing). Holdings show on Holdings and Overview."
              action={
                <Button
                  type="button"
                  size="sm"
                  icon={<AppIcon name="plus" size={16} />}
                  onClick={() => setLinkingInvestments(true)}
                >
                  Connect
                </Button>
              }
            />
            <Option
              icon="receipt"
              title="Bank account or credit card"
              bucket="Spending"
              description="Chequing, savings and credit cards through Plaid. Purchases show on the Spending dashboard; transfers and card payments are left out so nothing is counted twice."
              action={
                <ConnectCardButton
                  label="Connect"
                  onConnected={done}
                  onNotConnected={(failed) => setPlaidMissed(failed ? 'failed' : 'closed')}
                />
              }
            />
            {plaidMissed ? (
              <li
                role="status"
                className="rounded-cp border border-cp-accent-border bg-cp-accent-soft p-4 text-sm text-cp-text"
                data-testid="plaid-missed-hint"
              >
                {plaidMissed === 'failed'
                  ? "Plaid couldn't connect that bank."
                  : "Didn't find your bank in Plaid?"}{' '}
                Some banks (RBC, HDFC, Axis, SBI and others) work better through their alert emails.{' '}
                <button
                  type="button"
                  className="font-medium text-cp-accent underline underline-offset-2"
                  onClick={() => setGmailOpen(true)}
                >
                  Use bank alert emails instead
                </button>
              </li>
            ) : null}
            <Option
              icon="mail"
              title="Bank not on Plaid? Use alert emails"
              bucket="Spending"
              description="For banks Plaid can't connect, like RBC or Indian banks. Pick your banks and CapitalPulse reads only their transaction alert emails in your Gmail."
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  icon={<AppIcon name="mail" size={16} />}
                  onClick={() => setGmailOpen(true)}
                >
                  Set up
                </Button>
              }
            />
            <Option
              icon="globe"
              title="Zerodha (India)"
              bucket="Investments"
              description="Indian stocks and funds through Kite. You'll be sent to Zerodha to sign in."
              action={
                <Button
                  type="button"
                  size="sm"
                  loading={kiteBusy}
                  icon={<AppIcon name="plus" size={16} />}
                  onClick={() => void startKite()}
                >
                  Connect
                </Button>
              }
            />
          </ul>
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
