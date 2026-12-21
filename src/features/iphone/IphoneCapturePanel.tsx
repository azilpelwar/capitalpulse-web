import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { env } from '@/config/env';
import { formatAgo, formatShortDate } from '@/features/spending/format';
import { captureService } from '@/services/capture';
import { CAPTURE_HEADER, CAPTURE_PATH, type CaptureReviewItem, type CaptureTokenInfo, type CreatedCaptureToken } from './contract';

interface IphoneCapturePanelProps {
  /** For "last used N min ago"; injectable for tests. */
  now?: number;
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        readOnly
        value={value}
        aria-label={label}
        onFocus={(e) => e.currentTarget.select()}
        className="min-w-0 flex-1 rounded-cp border border-cp-border bg-cp-canvas px-3 py-2 font-mono text-xs text-cp-text"
      />
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => {
          void navigator.clipboard
            .writeText(value)
            .then(() => setCopied(true))
            .catch(() => setCopied(false));
        }}
      >
        {copied ? 'Copied' : 'Copy'}
      </Button>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-cp-border text-xs text-cp-muted">
        {n}
      </span>
      <div className="min-w-0 flex-1 text-sm text-cp-muted">
        <p className="font-medium text-cp-text">{title}</p>
        <div className="mt-1 space-y-1">{children}</div>
      </div>
    </li>
  );
}

const Key = ({ children }: { children: ReactNode }) => (
  <code className="rounded border border-cp-border bg-cp-canvas px-1 py-0.5 text-[12px] text-cp-text">{children}</code>
);

/**
 * iPhone capture: an Apple Shortcut sends each Apple Pay tap and each bank
 * text alert to CapitalPulse as it happens. This panel makes the write-only
 * phone token, shows the Shortcut steps, and lists texts we couldn't read.
 */
export function IphoneCapturePanel({ now }: IphoneCapturePanelProps) {
  const [tokens, setTokens] = useState<CaptureTokenInfo[] | null>(null);
  const [review, setReview] = useState<CaptureReviewItem[]>([]);
  const [label, setLabel] = useState('My iPhone');
  const [created, setCreated] = useState<CreatedCaptureToken | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clock] = useState(() => now ?? Date.now());

  const load = useCallback(async () => {
    try {
      setTokens(await captureService.listCaptureTokens());
    } catch {
      setTokens([]);
      setError("Couldn't load your phone tokens.");
    }
    try {
      setReview(await captureService.getCaptureReview());
    } catch {
      setReview([]);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      await load();
    })();
  }, [load]);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const name = label.trim();
    if (!name) return;
    setCreating(true);
    setError(null);
    try {
      setCreated(await captureService.createCaptureToken(name));
      await load();
    } catch {
      setError("Couldn't create the phone token. Try again.");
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
      await load();
    } catch {
      setError("Couldn't revoke the token. Try again.");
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

  return (
    <section
      id="iphone"
      className="rounded-cp-md border border-cp-border bg-cp-card p-5 md:p-6"
      aria-labelledby="iphone-capture-title"
    >
      <h2 id="iphone-capture-title" className="text-base font-medium tracking-tight text-cp-text">
        iPhone: Apple Pay taps and bank texts
      </h2>
      <p className="mt-1 text-sm text-cp-muted">
        An Apple Shortcut sends each Apple Pay purchase and each bank text alert to CapitalPulse within seconds. Useful
        for cards Plaid can't connect, like RBC. When Gmail, Plaid or a statement later has the same purchase, it is
        counted once. Sign-in codes are never stored.
      </p>

      <form onSubmit={(e) => void create(e)} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm text-cp-muted">
          Phone name
          <input
            type="text"
            value={label}
            maxLength={60}
            onChange={(e) => setLabel(e.target.value)}
            className="rounded-cp border border-cp-border px-3 py-2 text-sm"
          />
        </label>
        <Button type="submit" variant="secondary" size="sm" loading={creating} disabled={!label.trim()}>
          Create phone token
        </Button>
      </form>

      {created ? (
        <div className="mt-4 rounded-cp border border-cp-accent-border bg-cp-accent-soft p-4" data-testid="new-capture-token">
          <p className="text-sm font-medium text-cp-text">Copy this token now. It is shown once.</p>
          <div className="mt-2">
            <CopyField label="Phone token" value={created.token} />
          </div>
          <p className="mt-2 text-xs text-cp-muted">
            It can only add purchases to your account; it can't read anything. Revoke it if the phone is lost.
          </p>
        </div>
      ) : null}

      <ol className="mt-5 space-y-4" aria-label="Shortcut setup steps">
        <Step n={1} title="Apple Pay taps">
          <p>
            On the iPhone, open <strong>Shortcuts</strong> → <strong>Automation</strong> → <strong>+</strong> →{' '}
            <strong>Wallet</strong>. Pick your cards, choose <strong>Run Immediately</strong>, then{' '}
            <strong>New Blank Automation</strong>.
          </p>
          <p>
            Add <strong>Format Date</strong> (Current Date, custom format <Key>yyyy-MM-dd</Key>), then{' '}
            <strong>Get Contents of URL</strong> with:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              URL: <CopyField label="Capture URL" value={url} />
            </li>
            <li>
              Method <Key>POST</Key>, header <Key>{CAPTURE_HEADER}</Key> = {created ? 'the token above' : 'your phone token'}
            </li>
            <li>
              Request body <Key>JSON</Key>: <Key>kind</Key> = <Key>wallet</Key>, <Key>amount</Key> = Shortcut Input →
              Amount, <Key>merchant</Key> = Shortcut Input → Merchant, <Key>card</Key> = Shortcut Input → Card or Pass,{' '}
              <Key>date</Key> = Formatted Date
            </li>
          </ul>
        </Step>
        <Step n={2} title="Bank text alerts (optional)">
          <p>
            <strong>Automation</strong> → <strong>+</strong> → <strong>Message</strong>. Set <strong>Sender</strong> to
            your bank's alert number, choose <strong>Run Immediately</strong>, and add the same{' '}
            <strong>Get Contents of URL</strong> with body <Key>kind</Key> = <Key>sms</Key>, <Key>text</Key> = Shortcut
            Input → Content, <Key>date</Key> = Formatted Date.
          </p>
        </Step>
        <Step n={3} title="Test it">
          <p>
            Tap the play button on the automation. A test purchase shows on Spending with a <strong>Phone</strong> label.
            The token header must be exactly <Key>{CAPTURE_HEADER}</Key>.
          </p>
        </Step>
      </ol>
      {created ? null : (
        <p className="mt-3 text-xs text-cp-muted" data-testid="token-placeholder">
          Create a phone token above first; the header needs it.
        </p>
      )}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}

      <div className="mt-5">
        <h3 className="text-[13px] font-medium uppercase tracking-[0.06em] text-cp-muted">Phone tokens</h3>
        {tokens === null ? (
          <p className="mt-2 text-sm text-cp-muted">Loading…</p>
        ) : tokens.length === 0 ? (
          <p className="mt-2 text-sm text-cp-muted">No phone tokens yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-cp-border" aria-label="Phone tokens">
            {tokens.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-sm text-cp-text">{t.label}</div>
                  <div className="text-xs text-cp-muted">
                    Created {t.createdAt ? formatShortDate(t.createdAt) : "recently"} ·{' '}
                    {t.lastUsedAt ? `last used ${formatAgo(t.lastUsedAt, clock)}` : 'never used'}
                  </div>
                </div>
                {confirmingId === t.id ? (
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="danger" size="sm" onClick={() => void revoke(t.id)}>
                      Confirm revoke
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmingId(null)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button type="button" variant="ghost" size="sm" aria-label={`Revoke ${t.label}`} onClick={() => setConfirmingId(t.id)}>
                    Revoke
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
