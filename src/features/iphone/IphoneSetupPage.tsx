import { useState } from 'react';
import { BrandMark } from '@/design/BrandMark';
import { parsePhoneSetupHash } from './contract';
import { BankTextsStep, CheckStep, CopyButton, Step, WalletAutomationStep } from './setupSteps';

/**
 * Public page opened on the iPhone from the QR code in Settings. The setup
 * code and Shortcut id ride in the #fragment (never sent to a server), so no
 * sign-in is needed and the user can copy the code and add the shortcut on
 * the phone itself.
 */
export default function IphoneSetupPage() {
  const [setup] = useState(() => parsePhoneSetupHash(window.location.hash));

  return (
    <main className="min-h-screen bg-cp-canvas px-4 py-8 text-cp-text">
      <div className="mx-auto max-w-md space-y-6">
        <div className="flex items-center gap-2">
          <BrandMark accent="var(--cp-accent)" size={28} />
          <span className="text-sm font-medium">CapitalPulse</span>
        </div>
        <h1 className="text-xl font-medium tracking-tight">Set up Apple Pay tracking</h1>
        {setup.code ? (
          <ol className="space-y-5 rounded-cp-md border border-cp-border bg-cp-card p-5" aria-label="Setup steps">
            <Step n={1} title="Copy your setup code">
              <CopyButton value={setup.code} label="Copy setup code" variant="primary" size="lg" />
            </Step>
            <Step n={2} title="Add the CapitalPulse shortcut">
              {setup.shortcutUrl ? (
                <>
                  <a
                    href={setup.shortcutUrl}
                    className="inline-flex items-center justify-center rounded-cp border border-cp-border px-6 py-3.5 text-base font-medium text-cp-text"
                  >
                    Add shortcut
                  </a>
                  <p>
                    Tap <strong>Add Shortcut</strong>. When it asks for your setup code, paste it.
                  </p>
                </>
              ) : (
                <p>The ready-made shortcut isn't available yet. Follow Build it by hand in CapitalPulse Settings.</p>
              )}
            </Step>
            <WalletAutomationStep n={3} />
            <CheckStep n={4} />
            <BankTextsStep n="+" />
          </ol>
        ) : (
          <p className="text-sm text-cp-muted" role="alert">
            This link is missing its setup code. In CapitalPulse, open Settings, then iPhone, and scan the QR code again.
          </p>
        )}
        <p className="text-xs text-cp-muted">
          The code can only add purchases to your account. It can't read anything. You can remove this phone any time
          in Settings.
        </p>
      </div>
    </main>
  );
}
