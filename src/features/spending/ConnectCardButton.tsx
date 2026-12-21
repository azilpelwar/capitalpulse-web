import { useCallback, useEffect, useState } from 'react';
import { usePlaidLink, type PlaidLinkOnSuccess, type PlaidLinkOptions } from 'react-plaid-link';
import { spendingService } from '@/services/spending';
import { Button } from '@/components/ui/Button';
import { AppIcon } from '@/design/Icons';
import { savePendingPlaidLink } from '@/features/connections/plaidOAuth';

interface ConnectCardButtonProps {
  /** Called after the card is linked and the public token exchanged. */
  onConnected: () => void;
  variant?: 'primary' | 'secondary';
  label?: string;
  /** Plaid Link closed without a connection (bank not found, sign-in failed, or cancelled). */
  onNotConnected?: (failed: boolean) => void;
}

/**
 * "Connect a card": same flow as features/brokers/PlaidLink (create link token →
 * open Plaid Link → exchange public token), but with purpose 'spending' so the
 * backend asks Plaid for card transactions instead of investments. The token is
 * only fetched when the user clicks, so the page doesn't call Plaid on every visit.
 */
export function ConnectCardButton({
  onConnected,
  variant = 'primary',
  label = 'Connect a card',
  onNotConnected,
}: ConnectCardButtonProps) {
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSuccess = useCallback<PlaidLinkOnSuccess>(
    async (publicToken) => {
      setBusy(true);
      try {
        const res = await spendingService.exchangeSpendingPublicToken(publicToken);
        if (!res.success) throw new Error('exchange failed');
        onConnected();
      } catch {
        setError("Couldn't finish connecting the card. Try again.");
        onNotConnected?.(true);
      } finally {
        setBusy(false);
        setLinkToken(null);
      }
    },
    [onConnected, onNotConnected],
  );

  const config: PlaidLinkOptions = {
    token: linkToken,
    onSuccess,
    onExit: (err) => {
      setBusy(false);
      setLinkToken(null);
      onNotConnected?.(err != null);
    },
  };
  const { open, ready } = usePlaidLink(config);

  // Open Link as soon as the token is ready (same pattern as brokers/PlaidLink).
  useEffect(() => {
    if (ready && linkToken) open();
  }, [ready, linkToken, open]);

  const start = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await spendingService.createSpendingLinkToken();
      if (!res.link_token) throw new Error('no link token');
      // Kept for the mobile OAuth return to /connections (see connections/plaidOAuth.ts).
      savePendingPlaidLink(res.link_token, 'spending');
      setLinkToken(res.link_token);
    } catch {
      setError("Couldn't start the card connection. Try again in a moment.");
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        variant={variant}
        size="sm"
        loading={busy}
        icon={<AppIcon name="plus" size={16} />}
        onClick={() => void start()}
      >
        {label}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
    </div>
  );
}
