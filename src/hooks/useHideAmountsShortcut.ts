import { useEffect } from 'react';
import { toggleAmountsHidden } from '@/design/amountVisibility';

/** Keyboard shortcut for the privacy toggle (like banking apps). */
export const HIDE_AMOUNTS_KEY = 'i';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/**
 * Press `I` anywhere (outside text fields) to hide or show amounts.
 * Mount once per shell (AppLayout, kiosk).
 */
export function useHideAmountsShortcut(): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (event.key.toLowerCase() !== HIDE_AMOUNTS_KEY) return;
      if (isTypingTarget(event.target)) return;
      event.preventDefault();
      toggleAmountsHidden();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
