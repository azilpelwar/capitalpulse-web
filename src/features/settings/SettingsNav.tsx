import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { AppIcon, type AppIconName } from '@/design/Icons';

export interface SettingsNavItem {
  /** The section's element id. */
  id: string;
  label: string;
  icon: AppIconName;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Which section is at the top of the viewport right now (the last one whose top has passed the offset). */
function useActiveSection(ids: readonly string[]): [string, (id: string) => void] {
  const [active, setActive] = useState(ids[0] ?? '');

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const offset = 160;
      let current = ids[0] ?? '';
      for (const id of ids) {
        const node = document.getElementById(id);
        if (!node) continue;
        if (node.getBoundingClientRect().top - offset <= 0) current = id;
      }
      // At the very bottom the last section may be too short to reach the offset.
      const doc = document.documentElement;
      if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) {
        const last = [...ids].reverse().find((id) => document.getElementById(id));
        if (last) current = last;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (frame === 0) frame = window.requestAnimationFrame(measure);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [ids]);

  return [active, setActive];
}

/**
 * Section nav for Settings: a sticky list on the left from `lg` up, a compact
 * row of chips that scrolls sideways under the header on smaller screens.
 * Links are real `#section` anchors, so they work with the keyboard and without JS scroll.
 * Pass a stable `items` array (a module constant).
 */
export function SettingsNav({ items }: { items: readonly SettingsNavItem[] }) {
  const ids = useMemo(() => items.map((item) => item.id), [items]);
  const [active, setActive] = useActiveSection(ids);
  const chipRowRef = useRef<HTMLUListElement | null>(null);

  // Keep the current chip in view inside its own row (never scrolls the page).
  useEffect(() => {
    const row = chipRowRef.current;
    const chip = row?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!row || !chip) return;
    const left = chip.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft) row.scrollLeft = left - 8;
    else if (left + chip.offsetWidth > row.scrollLeft + row.clientWidth) {
      row.scrollLeft = left + chip.offsetWidth - row.clientWidth + 8;
    }
  }, [active]);

  const go = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    setActive(id);
    target.scrollIntoView({ behavior: prefersReducedMotion() ? 'instant' : 'smooth', block: 'start' });
    // Move keyboard and screen-reader focus to the section without a second jump.
    const heading = target.querySelector<HTMLElement>('h2');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  };

  return (
    <>
      <nav
        aria-label="Settings sections"
        data-testid="settings-nav-compact"
        className="sticky top-16 z-20 -mx-4 -mt-6 mb-4 border-b border-cp-border bg-cp-canvas px-4 py-2 sm:-mx-6 sm:-mt-8 sm:px-6 lg:hidden"
      >
        <ul ref={chipRowRef} className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {items.map((item) => {
            const current = item.id === active;
            return (
              <li key={item.id} className="shrink-0">
                <a
                  href={`#${item.id}`}
                  aria-current={current ? 'true' : undefined}
                  onClick={(event) => go(event, item.id)}
                  className={`inline-flex min-h-10 items-center whitespace-nowrap rounded-full border px-3 text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 ${
                    current
                      ? 'border-transparent bg-cp-accent-soft text-cp-accent'
                      : 'border-cp-border bg-cp-card text-cp-muted hover:text-cp-text'
                  }`}
                >
                  {item.label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      <nav
        aria-label="Settings sections"
        data-testid="settings-nav"
        className="sticky top-24 hidden w-[232px] shrink-0 flex-col gap-0.5 lg:flex"
      >
        {items.map((item) => {
          const current = item.id === active;
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={current ? 'true' : undefined}
              onClick={(event) => go(event, item.id)}
              className={`flex min-h-10 items-center gap-2.5 rounded-cp px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 ${
                current ? 'bg-cp-accent-soft text-cp-accent' : 'text-cp-muted hover:text-cp-text'
              }`}
            >
              <AppIcon name={item.icon} size={18} color="currentColor" />
              {item.label}
            </a>
          );
        })}
      </nav>
    </>
  );
}
