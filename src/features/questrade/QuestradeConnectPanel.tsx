import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { AppIcon } from '@/design/Icons';
import { friendlyError } from '@/features/gmail/friendlyError';
import { questradeService } from '@/services/questrade';
import { QUESTRADE_API_CENTRE_URL, type QuestradeSyncResult } from './contract';

interface QuestradeConnectPanelProps {
  onConnected: (result: QuestradeSyncResult) => void;
  onBack?: () => void;
}

/**
 * Paste a Questrade personal API token. Read-only: CapitalPulse reads
 * accounts and positions, never places orders.
 */
export function QuestradeConnectPanel({ onConnected, onBack }: QuestradeConnectPanelProps) {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const t = token.trim();
    if (!t) return;
    setBusy(true);
    setError(null);
    try {
      const r = await questradeService.connectQuestrade(t);
      setToken('');
      onConnected(r);
    } catch (err: unknown) {
      setError(friendlyError(err, "Couldn't connect Questrade. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-cp border border-cp-border bg-cp-canvas p-4" data-testid="questrade-panel">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-cp-muted">
        <li>Sign in to Questrade on a computer and open <strong>API Centre</strong> from the menu under your name.</li>
        <li>Turn on API access if asked, then <strong>Register a personal app</strong>.</li>
        <li>
          Select <strong>Generate new token</strong> and copy it. Paste it below within a few minutes.
        </li>
      </ol>
      <p className="mt-2 text-xs text-cp-muted">
        Read-only: CapitalPulse reads accounts and positions and never places trades. Questrade's token works once;
        CapitalPulse swaps it for a new one each day so it stays connected.{' '}
        <a href={QUESTRADE_API_CENTRE_URL} target="_blank" rel="noreferrer" className="text-cp-accent underline underline-offset-2">
          Questrade's guide
        </a>
      </p>
      <form onSubmit={(e) => void submit(e)} className="mt-3 flex flex-wrap items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-cp-muted">
          Questrade token
          <input
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="rounded-cp border border-cp-border bg-cp-card px-3 py-2 font-mono text-sm text-cp-text"
          />
        </label>
        <Button type="submit" size="sm" loading={busy} disabled={!token.trim()} icon={<AppIcon name="plus" size={16} />}>
          Connect
        </Button>
        {onBack ? (
          <Button type="button" size="sm" variant="ghost" onClick={onBack}>
            Back
          </Button>
        ) : null}
      </form>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
    </div>
  );
}
