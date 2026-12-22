import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { CreatedWidgetToken, WidgetTokenInfo } from '@/features/spending/contract';
import { spendingService } from '@/services/spending';
import { Button } from '@/components/ui/Button';
import { SettingsSectionHeader } from '@/features/settings/SettingsSection';
import { formatAgo, formatShortDate } from '@/features/spending/format';
import { kioskUrlFor } from '@/features/spending/kioskToken';

interface WidgetLinksPanelProps {
  /** For "last used N min ago"; injectable for tests. */
  now?: number;
}

/**
 * "Fridge tablet & phone widget": create a read-only link, show it once, list and revoke links.
 */
export function WidgetLinksPanel({ now }: WidgetLinksPanelProps) {
  const [tokens, setTokens] = useState<WidgetTokenInfo[] | null>(null);
  const [switchedOff, setSwitchedOff] = useState(false);
  const [label, setLabel] = useState('Fridge tablet');
  const [created, setCreated] = useState<CreatedWidgetToken | null>(null);
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clock] = useState(() => now ?? Date.now());

  const load = useCallback(async () => {
    try {
      const res = await spendingService.listWidgetTokens();
      setTokens(res.tokens);
      setSwitchedOff(res.enabled === false);
    } catch {
      setTokens([]);
      setError("Couldn't load your widget links.");
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      await load();
    })();
  }, [load]);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    const name = label.trim();
    if (!name) return;
    setCreating(true);
    setError(null);
    setCopied(false);
    try {
      const res = await spendingService.createWidgetToken(name);
      setCreated(res);
      await load();
    } catch {
      setError("Couldn't create the link. Try again.");
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    setError(null);
    try {
      await spendingService.revokeWidgetToken(id);
      if (created?.id === id) setCreated(null);
      setConfirmingId(null);
      await load();
    } catch {
      setError("Couldn't revoke the link. Try again.");
    }
  };

  const url = created ? kioskUrlFor(created.token, window.location.origin) : null;
  const compactUrl = created
    ? kioskUrlFor(created.token, window.location.origin, { compact: true })
    : null;

  const handleCopy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError('Copy failed. Select the link and copy it by hand.');
    }
  };

  return (
    <section
      id="links"
      data-settings-section="links"
      className="scroll-mt-32 rounded-cp-md border border-cp-border bg-cp-card p-5 sm:p-6 lg:scroll-mt-24"
      aria-labelledby="widget-links-title"
    >
      <SettingsSectionHeader
        icon="brokers"
        headingId="widget-links-title"
        title={<>Fridge tablet &amp; phone widget</>}
        description={
          <>
            A read-only link that shows today's and this month's spending without signing in. Anyone with the link
            can see your totals, merchants and categories, so only open it on your own devices and revoke it if a
            device is lost.
          </>
        }
      />

      {switchedOff ? (
        <p
          role="status"
          className="mb-4 rounded-cp border border-cp-border bg-cp-canvas px-3 py-2 text-sm text-cp-text"
        >
          Display links are switched off in CapitalPulse right now, so a link won't open yet. Links you
          already made are kept and start working once this is switched on.
        </p>
      ) : null}

      <form onSubmit={(e) => void handleCreate(e)} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm text-cp-muted">
          Link name
          <input
            type="text"
            value={label}
            maxLength={60}
            onChange={(e) => setLabel(e.target.value)}
            className="min-h-10 rounded-cp border border-cp-border bg-cp-canvas px-3 py-2 text-sm text-cp-text"
          />
        </label>
        <Button type="submit" variant="secondary" size="sm" loading={creating} disabled={switchedOff || !label.trim()}>
          Create link
        </Button>
      </form>

      {url ? (
        <div
          className="mt-4 rounded-cp border border-cp-accent-border bg-cp-accent-soft p-4"
          data-testid="new-widget-link"
        >
          <p className="text-sm font-medium text-cp-text">
            Copy this link now. It is shown once and can't be shown again.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              readOnly
              value={url}
              aria-label="Kiosk link"
              onFocus={(e) => e.currentTarget.select()}
              className="min-h-10 min-w-0 flex-1 rounded-cp border border-cp-border bg-cp-canvas px-3 py-2 font-mono text-xs text-cp-text"
            />
            <Button type="button" variant="secondary" size="sm" onClick={() => void handleCopy()}>
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <p className="mt-2 text-xs text-cp-muted">
            Open it on the tablet; it remembers the link after the first visit. For a small card on
            a phone home screen, use the compact version:
          </p>
          <input
            readOnly
            value={compactUrl ?? ''}
            aria-label="Compact phone link"
            onFocus={(e) => e.currentTarget.select()}
            className="mt-1 w-full rounded-cp border border-cp-border px-3 py-2 text-xs font-mono"
          />
          <button
            type="button"
            className="mt-2 text-xs text-cp-muted underline"
            onClick={() => setCreated(null)}
          >
            I've saved it, hide the link
          </button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}

      <div className="mt-5">
        <h3 className="text-[13px] font-medium uppercase tracking-[0.06em] text-cp-muted">Active links</h3>
        {tokens === null ? (
          <p className="mt-2 text-sm text-cp-muted">Loading…</p>
        ) : tokens.length === 0 ? (
          <p className="mt-2 text-sm text-cp-muted">No links yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-cp-border" aria-label="Widget links">
            {tokens.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-sm text-cp-text truncate">{t.label}</div>
                  <div className="text-xs text-cp-muted">
                    Created {formatShortDate(t.createdAt)} ·{' '}
                    {t.lastUsedAt ? `last used ${formatAgo(t.lastUsedAt, clock)}` : 'never used'}
                  </div>
                </div>
                {confirmingId === t.id ? (
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="danger" size="sm" onClick={() => void handleRevoke(t.id)}>
                      Confirm revoke
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmingId(null)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Revoke ${t.label}`}
                    onClick={() => setConfirmingId(t.id)}
                  >
                    Revoke
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
