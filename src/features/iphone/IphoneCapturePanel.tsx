import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { env } from '@/config/env';
import { formatAgo, formatShortDate } from '@/features/spending/format';
import { captureService } from '@/services/capture';
import {
  CAPTURE_HEADER,
  CAPTURE_PATH,
  phoneSetupLink,
  shortcutIdFromUrl,
  type CaptureReviewItem,
  type CaptureTokenInfo,
  type CreatedCaptureToken,
} from './contract';
import { QrCode } from './QrCode';
import { SettingsSectionHeader } from '@/features/settings/SettingsSection';
import { BankTextsStep, CheckStep, CopyButton, Step, TurnOnStep } from './setupSteps';

interface IphoneCapturePanelProps {
  /** For "last used N min ago"; injectable for tests. */
  now?: number;
  /** How often to check for the first run of a new code; injectable for tests. */
  pollMs?: number;
}

function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        readOnly
        value={value}
        aria-label={label}
        onFocus={(e) => e.currentTarget.select()}
        className="min-w-0 flex-1 rounded-cp border border-cp-border bg-cp-canvas px-3 py-2 font-mono text-xs text-cp-text"
      />
      <CopyButton value={value} />
    </div>
  );
}

const Key = ({ children }: { children: ReactNode }) => (
  <code className="rounded border border-cp-border bg-cp-canvas px-1 py-0.5 text-[12px] text-cp-text">{children}</code>
);

/** How often to look for the first run of a new code, and for how long. */
const POLL_MS = 4000;
const POLL_FOR_MS = 10 * 60_000;

/**
 * iPhone capture: a shared "CapitalPulse" Shortcut sends each Apple Pay tap
 * and bank text alert to CapitalPulse. Setup is: get a code, add the shared
 * Shortcut (it asks for the code), turn on its Wallet automation (iOS 27
 * shares it with the shortcut; older iOS makes it by hand), run it once.
 * The QR code opens /iphone-setup on the phone so the code can be pasted
 * there. Build-it-by-hand steps stay for when no shared link is set.
 */
export function IphoneCapturePanel({ now, pollMs = POLL_MS }: IphoneCapturePanelProps) {
  const [tokens, setTokens] = useState<CaptureTokenInfo[] | null>(null);
  const [shortcutUrl, setShortcutUrl] = useState<string | null>(null);
  const [review, setReview] = useState<CaptureReviewItem[]>([]);
  const [created, setCreated] = useState<CreatedCaptureToken | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clock, setClock] = useState(() => now ?? Date.now());

  const loadTokens = useCallback(async () => {
    try {
      const setup = await captureService.listCaptureTokens();
      setTokens(setup.tokens);
      setShortcutUrl(shortcutIdFromUrl(setup.shortcutUrl) ? setup.shortcutUrl : null);
    } catch {
      setTokens((t) => t ?? []);
      setError("Couldn't load your phones.");
    }
  }, []);

  const load = useCallback(async () => {
    await loadTokens();
    try {
      setReview(await captureService.getCaptureReview());
    } catch {
      setReview([]);
    }
  }, [loadTokens]);

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      await load();
    })();
  }, [load]);

  const createdInfo = created ? tokens?.find((t) => t.id === created.id) : undefined;
  const waiting = Boolean(created && !createdInfo?.lastUsedAt);

  // After a new code, watch for the shortcut's first run so step 4 turns green.
  useEffect(() => {
    if (!waiting) return;
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started > POLL_FOR_MS) {
        clearInterval(timer);
        return;
      }
      void loadTokens().then(() => setClock(now ?? Date.now()));
    }, pollMs);
    return () => clearInterval(timer);
  }, [waiting, pollMs, loadTokens, now]);

  const create = async () => {
    setCreating(true);
    setError(null);
    try {
      const count = tokens?.length ?? 0;
      setCreated(await captureService.createCaptureToken(count === 0 ? 'My iPhone' : `iPhone ${count + 1}`));
      await loadTokens();
    } catch {
      setError("Couldn't make a setup code. If you already have 5 phones, remove one below first.");
    } finally {
      setCreating(false);
    }
  };

  const revoke = async (id: string) => {
    setError(null);
    try {
      await captureService.revokeCaptureToken(id);
      if (created?.id === id) setCreated(null);
      setConfirmingId(null);
      await loadTokens();
    } catch {
      setError("Couldn't remove the phone. Try again.");
    }
  };

  const dismiss = async (id: string) => {
    try {
      await captureService.dismissCaptureReview(id);
      setReview((r) => r.filter((x) => x.id !== id));
    } catch {
      setError("Couldn't dismiss that text. Try again.");
    }
  };

  const url = `${env.apiBaseUrl.replace(/\/$/, '')}${CAPTURE_PATH}`;
  const connected = (tokens ?? []).filter((t) => t.lastUsedAt);

  const checkStatus = created ? (
    waiting ? (
      <p className="text-sm text-cp-muted" role="status" data-testid="capture-waiting">
        Waiting for your iPhone…
      </p>
    ) : (
      <p className="text-sm font-medium text-cp-gain" role="status" data-testid="capture-connected">
        Connected. Your Apple Pay taps will show on Spending with a Phone label.
      </p>
    )
  ) : null;

  return (
    <section
      id="iphone"
      data-settings-section="iphone"
      className="scroll-mt-32 rounded-cp-md border border-cp-border bg-cp-card p-5 sm:p-6 lg:scroll-mt-24"
      aria-labelledby="iphone-capture-title"
    >
      <SettingsSectionHeader
        icon="bolt"
        headingId="iphone-capture-title"
        title="iPhone: Apple Pay taps and bank texts"
        description={
          <>
            Your iPhone tells CapitalPulse about each Apple Pay purchase within seconds. Useful for cards Plaid can't
            connect. If Plaid or a statement later has the same purchase, it is counted once.
          </>
        }
      />
      {connected.length > 0 && !created ? (
        <p className="mt-3 text-sm text-cp-text" data-testid="capture-connected-summary">
          <span className="font-medium text-cp-gain">Connected:</span>{' '}
          {connected.map((t) => `${t.label} (last used ${formatAgo(t.lastUsedAt as string, clock)})`).join(', ')}
        </p>
      ) : null}

      <ol className="mt-5 space-y-5" aria-label="Setup steps">
        <Step n={1} title="Get your setup code">
          {created ? (
            <div
              className="flex flex-wrap items-start gap-4 rounded-cp border border-cp-accent-border bg-cp-accent-soft p-4"
              data-testid="new-capture-token"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <code
                    aria-label="Setup code"
                    className="min-w-0 flex-1 break-all rounded-cp border border-cp-border bg-cp-canvas px-3 py-2 font-mono text-xs text-cp-text"
                  >
                    {created.token}
                  </code>
                  <CopyButton value={created.token} label="Copy code" variant="primary" />
                </div>
                <p className="text-xs text-cp-muted">
                  Shown once. It can only add purchases to your account; it can't read anything.
                </p>
              </div>
              <div className="flex flex-col items-center gap-1 text-center">
                <QrCode
                  value={phoneSetupLink(window.location.origin, created.token, shortcutUrl)}
                  label="Scan with your iPhone camera to set up on the phone"
                />
                <p className="max-w-[180px] text-xs text-cp-muted">
                  On a computer? Scan this with your iPhone camera to do the rest there.
                </p>
              </div>
            </div>
          ) : (
            <Button type="button" variant="primary" size="sm" loading={creating} onClick={() => void create()}>
              Get setup code
            </Button>
          )}
        </Step>
        <Step n={2} title="Add the CapitalPulse shortcut">
          {shortcutUrl ? (
            <>
              <a
                href={shortcutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-cp border border-cp-border px-3 py-2 text-sm font-medium text-cp-text hover:border-primary-300"
              >
                Add shortcut
              </a>
              <p>
                On your iPhone, tap <strong>Add Shortcut</strong>. When it asks for your setup code, paste it.
              </p>
            </>
          ) : (
            <p data-testid="no-shortcut-link">
              The ready-made shortcut isn't available yet. Use <strong>Build it by hand</strong> below instead.
            </p>
          )}
        </Step>
        <TurnOnStep n={3} />
        <CheckStep n={4} status={checkStatus} />
        <BankTextsStep n="+" />
      </ol>

      <details className="mt-5 rounded-cp border border-cp-border p-4" open={!shortcutUrl}>
        <summary className="cursor-pointer py-2.5 text-sm font-medium text-cp-text">Build it by hand</summary>
        <ol className="mt-4 space-y-4" aria-label="Build it by hand steps">
          <Step n={1} title="Apple Pay taps">
            <p>
              On the iPhone, open <strong>Shortcuts</strong> → <strong>Automation</strong> → <strong>+</strong> →{' '}
              <strong>Wallet</strong>. Pick your cards, choose <strong>Run Immediately</strong>, then{' '}
              <strong>New Blank Automation</strong>.
            </p>
            <p>
              Add <strong>Get Contents of URL</strong> with:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                URL: <CopyField label="Capture URL" value={url} />
              </li>
              <li>
                Method <Key>POST</Key>, header <Key>{CAPTURE_HEADER}</Key> = your setup code
              </li>
              <li>
                Request body <Key>JSON</Key>: <Key>kind</Key> = <Key>wallet</Key>, <Key>amount</Key> = Shortcut Input →
                Amount, <Key>merchant</Key> = Shortcut Input → Merchant, <Key>card</Key> = Shortcut Input → Card or Pass
              </li>
            </ul>
          </Step>
          <Step n={2} title="Bank text alerts (optional)">
            <p>
              <strong>Automation</strong> → <strong>+</strong> → <strong>Message</strong>. Set <strong>Sender</strong>{' '}
              to your bank's alert number, choose <strong>Run Immediately</strong>, and add the same{' '}
              <strong>Get Contents of URL</strong> with body <Key>kind</Key> = <Key>sms</Key>, <Key>text</Key> =
              Shortcut Input → Content.
            </p>
          </Step>
        </ol>
      </details>

      {error ? (
        <p role="alert" className="mt-3 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}

      <div className="mt-5">
        <h3 className="text-[13px] font-medium uppercase tracking-[0.06em] text-cp-muted">Your phones</h3>
        {tokens === null ? (
          <p className="mt-2 text-sm text-cp-muted">Loading…</p>
        ) : tokens.length === 0 ? (
          <p className="mt-2 text-sm text-cp-muted">No phones set up yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-cp-border" aria-label="Your phones">
            {tokens.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-sm text-cp-text">{t.label}</div>
                  <div className="text-xs text-cp-muted">
                    Added {t.createdAt ? formatShortDate(t.createdAt) : 'recently'} ·{' '}
                    {t.lastUsedAt ? `last used ${formatAgo(t.lastUsedAt, clock)}` : 'not used yet'}
                  </div>
                </div>
                {confirmingId === t.id ? (
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="danger" size="sm" onClick={() => void revoke(t.id)}>
                      Confirm remove
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmingId(null)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${t.label}`} onClick={() => setConfirmingId(t.id)}>
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {review.length > 0 ? (
        <div className="mt-5" data-testid="capture-review">
          <h3 className="text-[13px] font-medium uppercase tracking-[0.06em] text-cp-muted">Texts we couldn't read</h3>
          <p className="mt-1 text-xs text-cp-muted">Not counted as spending. Dismiss to delete the text.</p>
          <ul className="mt-2 divide-y divide-cp-border">
            {review.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 py-2.5">
                <p className="min-w-0 flex-1 break-words text-sm text-cp-text">{r.text}</p>
                <Button type="button" variant="ghost" size="sm" onClick={() => void dismiss(r.id)}>
                  Dismiss
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
