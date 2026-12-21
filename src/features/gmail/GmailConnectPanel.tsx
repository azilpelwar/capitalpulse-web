import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { AppIcon } from '@/design/Icons';
import { friendlyError } from './friendlyError';
import { gmailService } from '@/services/gmail';
import { BankPicker } from './BankPicker';
import type { GmailBankId, GmailSelection, GmailStatus } from './contract';
import { selectionIsEmpty } from './contract';

interface GmailConnectPanelProps {
  onBack: () => void;
  /** Banks to tick up front (Add connection already knows the bank). */
  preselect?: GmailBankId[];
}

/**
 * Inside Add connection: pick banks, then go to Google to allow read-only
 * Gmail access. Google sends the user back to /auth/gmail/callback.
 */
export function GmailConnectPanel({ onBack, preselect }: GmailConnectPanelProps) {
  const [status, setStatus] = useState<GmailStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selection, setSelection] = useState<GmailSelection>({ banks: preselect ?? [], extraSenders: [] });
  const preselectRef = useRef(preselect ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    gmailService
      .getGmailStatus(ctrl.signal)
      .then((s) => {
        setStatus(s);
        if (s.connected) {
          const known = new Set(s.catalog.map((b) => b.id));
          const extra = preselectRef.current.filter((b) => known.has(b) && !s.banks.includes(b));
          setSelection({ banks: [...s.banks, ...extra], extraSenders: s.extraSenders });
        }
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setLoadError(friendlyError(e, "Couldn't load Gmail settings"));
      });
    return () => ctrl.abort();
  }, []);

  const start = async () => {
    setError(null);
    setBusy(true);
    try {
      const url = await gmailService.getGmailAuthUrl(selection);
      window.location.href = url;
    } catch (e: unknown) {
      setError(friendlyError(e, "Couldn't start the Gmail connection. Try again."));
      setBusy(false);
    }
  };

  return (
    <div className="rounded-cp border border-cp-border bg-cp-canvas p-4">
      <button
        type="button"
        onClick={onBack}
        className="mb-3 text-sm text-cp-muted underline-offset-2 hover:text-cp-text hover:underline"
      >
        ← Back
      </button>
      <h3 className="text-[15px] font-medium text-cp-text">Track a bank through its alert emails</h3>
      <p className="mt-1 text-sm leading-relaxed text-cp-muted">
        For banks Plaid can't connect. CapitalPulse reads only the alert emails your bank sends (purchases,
        withdrawals), checks every 10 minutes, and never sends or deletes mail. Turn on transaction alerts in your
        bank's app so every purchase sends an email.
      </p>

      {loadError ? (
        <p role="alert" className="mt-3 text-sm text-cp-loss">
          {loadError}
        </p>
      ) : !status ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-cp-muted">
          <AppIcon name="spinner" size={16} className="animate-spin" /> Loading…
        </p>
      ) : !status.enabled ? (
        <p className="mt-3 text-sm text-cp-muted" data-testid="gmail-disabled">
          Gmail connections aren't turned on yet. Check back soon.
        </p>
      ) : (
        <>
          <p className="mb-3 mt-4 text-sm font-medium text-cp-text">Which banks should we look for?</p>
          <BankPicker catalog={status.catalog} value={selection} onChange={setSelection} disabled={busy} />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              type="button"
              size="sm"
              loading={busy}
              disabled={selectionIsEmpty(selection)}
              icon={<AppIcon name="mail" size={16} />}
              onClick={() => void start()}
            >
              {status.connected ? 'Reconnect Gmail' : 'Continue to Google'}
            </Button>
            <span className="text-xs text-cp-muted">Read-only access. You can disconnect any time.</span>
          </div>
          {error ? (
            <p role="alert" className="mt-3 text-sm text-cp-loss">
              {error}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
