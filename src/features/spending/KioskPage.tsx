import { useCallback, useEffect, useRef, useState } from 'react';
import type { SpendingSummary } from '@/features/spending/contract';
import { KioskCompactView, KioskFullView } from '@/features/spending/KioskViews';
import { browserTimeZone, formatAgo } from '@/features/spending/format';
import { isSummaryStale, newestSyncAt, sourcesNeedingAttention } from '@/features/spending/freshness';
import { takeKioskToken } from '@/features/spending/kioskToken';
import { useIdleCursor, useWakeLock } from '@/features/spending/kioskHooks';
import { spendingService } from '@/services/spending';
import {
  applyThemeToDocument,
  getAppliedTheme,
  getSystemThemePreference,
  subscribeToSystemTheme,
} from '@/design/theme';
import { HideAmountsToggle } from '@/design/HideAmountsToggle';
import { useHideAmountsShortcut } from '@/hooks/useHideAmountsShortcut';
import { isApiError } from '@/lib/api/errors';

/** Refresh cadence. The backend syncs cards a few times a day, so this is plenty. */
const KIOSK_REFRESH_MS = 5 * 60 * 1000;
const CLOCK_TICK_MS = 30 * 1000;

type KioskError = 'revoked' | 'off' | 'server' | 'offline';

/** Only a request that got no answer may be blamed on the device's connection. */
function kioskErrorFor(err: unknown): KioskError {
  if (!isApiError(err) || err.status === undefined) return 'offline';
  if (err.status === 401 || err.status === 403) return 'revoked';
  // The endpoint answers 404 to everyone while display links are switched off.
  if (err.status === 404) return 'off';
  return 'server';
}

/** Full-screen text when there is nothing to show yet; `banner` when older data stays on screen. */
const ERROR_TEXT: Record<KioskError, { title: string; body: string; banner: string }> = {
  revoked: {
    title: 'This display link no longer works',
    body: 'It may have been revoked or copied incompletely. Create a new link in CapitalPulse › Settings › Display links and open it on this device.',
    banner: 'This display link was revoked.',
  },
  off: {
    title: 'Display links are switched off',
    body: "This device's Wi-Fi is fine. Display links need to be switched on in CapitalPulse. This page checks again every 5 minutes.",
    banner: 'Display links are switched off.',
  },
  server: {
    title: 'CapitalPulse has a problem',
    body: "This device's Wi-Fi is fine, but CapitalPulse answered with an error. Retrying every 5 minutes.",
    banner: 'CapitalPulse has a problem.',
  },
  offline: {
    title: "Can't reach CapitalPulse",
    body: "Retrying every 5 minutes. Check this device's Wi-Fi. If other sites open, the problem is on CapitalPulse's side.",
    banner: "Can't reach CapitalPulse.",
  },
};

/** `?theme=light|dark` pins the theme; without it the kiosk follows the device's OS setting. */
function readQuery(): { compact: boolean; pinnedTheme: 'light' | 'dark' | null } {
  const params = new URLSearchParams(window.location.search);
  const theme = params.get('theme');
  return {
    compact: params.get('compact') === '1',
    pinnedTheme: theme === 'light' || theme === 'dark' ? theme : null,
  };
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-[6vmin]">
      <h1 className="text-[clamp(1.75rem,6vmin,4rem)] font-medium tracking-tight">{title}</h1>
      <p className="mt-[2vmin] max-w-[60ch] text-[clamp(1rem,3vmin,1.75rem)] text-cp-muted">{body}</p>
    </div>
  );
}

function Banner({ tone, children }: { tone: 'warn' | 'muted'; children: string }) {
  return (
    <div
      role="status"
      className={`px-[3vmin] py-[1.4vmin] text-[clamp(1rem,2.8vmin,2rem)] font-medium border-b ${
        tone === 'warn'
          ? 'bg-cp-loss-soft border-cp-loss-border text-cp-loss'
          : 'bg-cp-card border-cp-border text-cp-muted'
      }`}
    >
      {children}
    </div>
  );
}

function staleText(summary: SpendingSummary, now: number): string {
  const newest = newestSyncAt(summary.sources);
  const needsLogin = sourcesNeedingAttention(summary.sources).some((s) => s.status === 'login_required');
  const age = newest ? `Card data last updated ${formatAgo(newest, now)}.` : 'Cards have not synced yet.';
  return needsLogin
    ? `${age} A card needs reconnecting in CapitalPulse.`
    : `${age} Totals may be missing recent purchases.`;
}

/**
 * Always-on spending display for a wall tablet (and a compact phone card with ?compact=1).
 * Public route: authenticates with a read-only widget token, not Clerk.
 */
export default function KioskPage() {
  const [token] = useState(() => takeKioskToken());
  const [{ compact, pinnedTheme }] = useState(readQuery);
  const [systemTheme, setSystemTheme] = useState(getSystemThemePreference);
  const theme = pinnedTheme ?? systemTheme;
  const [summary, setSummary] = useState<SpendingSummary | null>(null);
  const [error, setError] = useState<KioskError | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const inFlight = useRef(false);

  useWakeLock(true);
  const cursorHidden = useIdleCursor(3000);
  useHideAmountsShortcut();

  useEffect(() => {
    if (pinnedTheme) return undefined;
    return subscribeToSystemTheme(setSystemTheme);
  }, [pinnedTheme]);

  // Follows the OS (or ?theme=). Restore the app theme on leave.
  useEffect(() => {
    const previous = getAppliedTheme();
    applyThemeToDocument(theme);
    return () => applyThemeToDocument(previous);
  }, [theme]);

  const load = useCallback(async () => {
    if (!token || inFlight.current) return;
    inFlight.current = true;
    try {
      const data = await spendingService.getWidgetSummary(token, browserTimeZone());
      setSummary(data);
      setError(null);
    } catch (err: unknown) {
      // Keep the last good data on screen; only the banner changes.
      setError(kioskErrorFor(err));
    } finally {
      inFlight.current = false;
      setNow(Date.now());
    }
  }, [token]);

  useEffect(() => {
    if (!token) return undefined;
    // Yield once so no setState runs synchronously in the effect body.
    void (async () => {
      await Promise.resolve();
      await load();
    })();
    const interval = setInterval(() => void load(), KIOSK_REFRESH_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [token, load]);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(tick);
  }, []);

  let body;
  if (!token) {
    body = (
      <Message
        title="No display link"
        body="Open the link from CapitalPulse › Settings › Display links on this device. It is remembered after the first visit, except in a private window."
      />
    );
  } else if (!summary && error) {
    body = <Message title={ERROR_TEXT[error].title} body={ERROR_TEXT[error].body} />;
  } else if (!summary) {
    body = <Message title="Loading spending…" body="" />;
  } else {
    body = compact ? <KioskCompactView summary={summary} now={now} /> : <KioskFullView summary={summary} now={now} />;
  }

  const banners: string[] = [];
  if (summary && error) {
    banners.push(`${ERROR_TEXT[error].banner} Showing data from ${formatAgo(summary.generatedAt, now)}.`);
  }
  const stale = summary ? isSummaryStale(summary, now) : false;

  return (
    <div
      data-theme={theme}
      data-testid="kiosk-root"
      className="fixed inset-0 flex flex-col bg-cp-canvas text-cp-text select-none"
      style={cursorHidden ? { cursor: 'none' } : undefined}
    >
      <div className="absolute top-[1.5vmin] right-[1.5vmin] z-10 opacity-60 hover:opacity-100">
        <HideAmountsToggle variant="inline" tooltipAlign="end" />
      </div>
      {summary && stale ? (
        <div data-testid="kiosk-stale">
          <Banner tone="warn">{staleText(summary, now)}</Banner>
        </div>
      ) : null}
      {banners.map((b) => (
        <div key={b} data-testid="kiosk-error">
          <Banner tone="muted">{b}</Banner>
        </div>
      ))}
      <main className="flex-1 min-h-0 overflow-y-auto">{body}</main>
    </div>
  );
}
