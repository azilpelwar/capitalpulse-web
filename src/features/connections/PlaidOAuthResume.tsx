import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { usePlaidLink, type PlaidLinkOnExit, type PlaidLinkOnSuccess } from 'react-plaid-link';
import { brokerService } from '@/services/broker';
import { spendingService } from '@/services/spending';
import { AppIcon } from '@/design/Icons';
import { clearPendingPlaidLink, loadPendingPlaidLink, type PendingPlaidLink } from './plaidOAuth';

export interface PlaidOAuthResult {
  ok: boolean;
  /** Shown to the user; null when they simply closed Plaid. */
  message: string | null;
}

interface PlaidOAuthResumeProps {
  onDone: (result: PlaidOAuthResult) => void;
}

const LOST_MESSAGE =
  "Your bank sign-in finished, but this browser lost the connection in progress. Start the connection again from Add connection.";

/**
 * Rendered on /connections when the URL carries oauth_state_id: the user is back
 * from their bank's sign-in page. Reopens Plaid Link with the saved link token so
 * Plaid can finish, then exchanges the public token for the right bucket.
 */
export function PlaidOAuthResume({ onDone }: PlaidOAuthResumeProps) {
  const [pending] = useState<PendingPlaidLink | null>(() => loadPendingPlaidLink());
  const location = useLocation();
  // The exact URL the bank sent us back to, oauth_state_id included. Captured once:
  // the page strips the Plaid params from the address bar when this finishes.
  const [receivedRedirectUri] = useState(
    () => `${window.location.origin}${location.pathname}${location.search}`,
  );
  const opened = useRef(false);
  const finished = useRef(false);

  const finish = useCallback(
    (result: PlaidOAuthResult) => {
      if (finished.current) return;
      finished.current = true;
      clearPendingPlaidLink();
      onDone(result);
    },
    [onDone],
  );

  const onSuccess = useCallback<PlaidLinkOnSuccess>(
    async (publicToken) => {
      try {
        if (pending?.purpose === 'spending') {
          const res = await spendingService.exchangeSpendingPublicToken(publicToken);
          if (!res.success) throw new Error('exchange failed');
        } else {
          const res = await brokerService.exchangePlaidPublicToken(publicToken);
          if (!res?.success) throw new Error('exchange failed');
        }
        finish({ ok: true, message: 'Account connected.' });
      } catch {
        finish({ ok: false, message: "Couldn't finish connecting the account. Try again." });
      }
    },
    [pending, finish],
  );

  const onExit = useCallback<PlaidLinkOnExit>(
    (err) => {
      finish({ ok: false, message: err ? "The bank connection didn't finish. Try again." : null });
    },
    [finish],
  );

  const { open, ready } = usePlaidLink({
    token: pending?.linkToken ?? null,
    receivedRedirectUri,
    onSuccess,
    onExit,
  });

  useEffect(() => {
    if (!pending) {
      finish({ ok: false, message: LOST_MESSAGE });
      return;
    }
    if (ready && !opened.current) {
      opened.current = true;
      open();
    }
  }, [pending, ready, open, finish]);

  if (!pending) return null;

  return (
    <div
      role="status"
      className="mb-6 flex items-center gap-3 rounded-cp-md border border-cp-border bg-cp-canvas p-4"
    >
      <AppIcon name="spinner" size={18} className="animate-spin text-cp-accent" />
      <p className="text-sm text-cp-text">Finishing your bank connection…</p>
    </div>
  );
}
