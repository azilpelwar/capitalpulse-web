import { useEffect, useState } from 'react';

/** Smaller changes are browser chrome (the address bar) sliding, not a keyboard. */
const MIN_KEYBOARD_PX = 120;

/** Pure: how much of the layout viewport the on-screen keyboard covers, 0 when it is closed. */
export function keyboardInset(layoutHeight: number, visualHeight: number, visualOffsetTop = 0): number {
  const covered = Math.round(layoutHeight - visualHeight - visualOffsetTop);
  return covered >= MIN_KEYBOARD_PX ? covered : 0;
}

/**
 * Height in px that the on-screen keyboard takes from the bottom of the page.
 * Phones resize only the visual viewport when the keyboard opens, so a layout
 * sized with `100dvh` keeps its bottom (the composer) under the keys. The chat
 * page subtracts this so the composer sits right above the keyboard.
 * Always 0 where there is no visualViewport API or no keyboard.
 */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const measure = () =>
      // Pinch-zoom also shrinks the visual viewport; that is not a keyboard.
      setInset(viewport.scale > 1.01 ? 0 : keyboardInset(window.innerHeight, viewport.height, viewport.offsetTop));
    measure();
    viewport.addEventListener('resize', measure);
    viewport.addEventListener('scroll', measure);
    return () => {
      viewport.removeEventListener('resize', measure);
      viewport.removeEventListener('scroll', measure);
    };
  }, []);

  return inset;
}
