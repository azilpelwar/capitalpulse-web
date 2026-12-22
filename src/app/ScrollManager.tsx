import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/** Scroll position of each history entry visited this session, by `location.key`. */
const positions = new Map<string, number>();

function scrollWindowTo(top: number): void {
  // `instant` so a page with smooth scrolling still starts where it should.
  window.scrollTo({ top, left: 0, behavior: 'instant' });
}

/**
 * Where the window is after a route change, for every route in the app:
 *
 * - a new page (link, redirect) starts at the top, or at its `#section` when the link names one;
 * - back / forward returns to where that page was left;
 * - a change of only the query or the hash on the same page is left alone
 *   (filters, in-page jump lists and their own smooth scrolling keep working).
 *
 * Render once inside the router. Renders nothing.
 */
export function ScrollManager() {
  const { pathname, hash, key } = useLocation();
  const navigationType = useNavigationType();
  const currentKey = useRef(key);
  const lastPathname = useRef(pathname);

  // Remember where each entry was left.
  useEffect(() => {
    const remember = () => positions.set(currentKey.current, window.scrollY);
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, []);

  useLayoutEffect(() => {
    const pathChanged = lastPathname.current !== pathname;
    if (currentKey.current === key) return undefined;
    currentKey.current = key;
    lastPathname.current = pathname;

    if (navigationType === 'POP') {
      const saved = positions.get(key);
      if (saved == null) return undefined;
      scrollWindowTo(saved);
      // Once more after paint, for pages that grow as they render.
      const frame = window.requestAnimationFrame(() => scrollWindowTo(saved));
      return () => window.cancelAnimationFrame(frame);
    }

    if (!pathChanged) return undefined;
    positions.delete(key);
    if (hash) {
      let id = hash.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch {
        // Keep the raw fragment.
      }
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: 'instant', block: 'start' });
        return undefined;
      }
    }
    scrollWindowTo(0);
    return undefined;
  }, [key, pathname, hash, navigationType]);

  return null;
}
