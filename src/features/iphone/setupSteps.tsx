import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';

/** Copies `value`; shows "Copied" after. */
export function CopyButton({
  value,
  label = 'Copy',
  variant = 'secondary',
  size = 'sm',
}: {
  value: string;
  label?: string;
  variant?: 'primary' | 'secondary';
  size?: 'sm' | 'md' | 'lg';
}) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={() => {
        void navigator.clipboard
          .writeText(value)
          .then(() => setCopied(true))
          .catch(() => setCopied(false));
      }}
    >
      {copied ? 'Copied' : label}
    </Button>
  );
}

export function Step({ n, title, children }: { n: number | string; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-cp-border text-xs text-cp-muted">
        {n}
      </span>
      <div className="min-w-0 flex-1 text-sm text-cp-muted">
        <p className="font-medium text-cp-text">{title}</p>
        <div className="mt-1 space-y-2">{children}</div>
      </div>
    </li>
  );
}

/** "Shortcuts › Automation › +" style path, one tap per chip. */
export function TapPath({ taps }: { taps: string[] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1 align-middle">
      {taps.map((t, i) => (
        <span key={`${t}-${i}`} className="inline-flex items-center gap-1">
          {i > 0 ? <span aria-hidden="true">›</span> : null}
          <strong className="rounded border border-cp-border bg-cp-canvas px-1.5 py-0.5 text-[12px] font-medium text-cp-text">
            {t}
          </strong>
        </span>
      ))}
    </span>
  );
}

/**
 * iOS 27 shares a shortcut's automation with it (switched off until the user
 * turns it on). iOS 26 and older can't share automations, so those users
 * still make the Wallet automation themselves.
 */
export function TurnOnStep({ n }: { n: number }) {
  return (
    <Step n={n} title="Turn it on">
      <p>
        On your iPhone: <TapPath taps={['Shortcuts', 'CapitalPulse']} />, then turn on the <strong>automation</strong>{' '}
        switch at the top. If it asks which cards, pick the ones you pay with.
      </p>
      <details data-testid="older-ios-steps">
        <summary className="cursor-pointer text-cp-text">No switch? (iPhone on iOS 26 or older)</summary>
        <p className="mt-2">
          <TapPath taps={['Shortcuts', 'Automation', '+', 'Wallet']} />. Pick your cards, choose{' '}
          <strong>Run Immediately</strong>, tap <strong>Next</strong>, then pick <strong>CapitalPulse</strong> from
          your shortcuts.
        </p>
      </details>
    </Step>
  );
}

export function CheckStep({ n, status }: { n: number; status?: ReactNode }) {
  return (
    <Step n={n} title="Check it works">
      <p>
        Open <strong>Shortcuts</strong> and tap <strong>CapitalPulse</strong> once. If your iPhone asks to allow the
        connection, tap <strong>Always Allow</strong>.
      </p>
      {status}
    </Step>
  );
}

export function BankTextsStep({ n }: { n: number | string }) {
  return (
    <Step n={n} title="Bank text alerts (optional)">
      <p>
        <TapPath taps={['Automation', '+', 'Message']} />, set <strong>Sender</strong> to your bank's alert number,
        choose <strong>Run Immediately</strong>, tap <strong>Next</strong> and pick <strong>CapitalPulse</strong>.
      </p>
    </Step>
  );
}
