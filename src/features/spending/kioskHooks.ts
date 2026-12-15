import { useEffect, useState } from 'react';

/**
 * Keep the screen on with the Screen Wake Lock API where available.
 * The browser drops the lock when the page is hidden, so it is re-acquired
 * on visibilitychange. No-op (returns false) where unsupported.
 */
export function useWakeLock(enabled = true): boolean {
  const [supported] = useState(
    () => typeof navigator !== 'undefined' && 'wakeLock' in navigator && !!navigator.wakeLock,
  );

  useEffect(() => {
    if (!enabled || !supported) return undefined;
    let sentinel: WakeLockSentinel | null = null;
    let disposed = false;

    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      if (sentinel && !sentinel.released) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (disposed) {
          void next.release().catch(() => {});
          return;
        }
        sentinel = next;
      } catch {
        // Denied (battery saver, not a secure context): the screen may sleep.
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void acquire();
    };

    void acquire();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinel && !sentinel.released) void sentinel.release().catch(() => {});
    };
  }, [enabled, supported]);

  return supported;
}

/** True after `idleMs` without pointer or touch activity; used to hide the cursor. */
export function useIdleCursor(idleMs = 3000): boolean {
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const arm = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), idleMs);
    };
    const onActivity = () => {
      setIdle(false);
      arm();
    };
    arm();
    const events = ['mousemove', 'pointerdown', 'touchstart', 'keydown'] as const;
    for (const e of events) window.addEventListener(e, onActivity, { passive: true });
    return () => {
      if (timer) clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, onActivity);
    };
  }, [idleMs]);

  return idle;
}
