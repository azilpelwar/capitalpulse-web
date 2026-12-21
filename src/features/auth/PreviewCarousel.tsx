import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type TouchEvent } from 'react';
import { AppIcon } from '@/design/Icons';

export interface CarouselSlide {
  id: string;
  title: string;
  body: string;
  /** The preview itself. Only the current slide is rendered. */
  render: () => ReactNode;
}

interface PreviewCarouselProps {
  slides: readonly CarouselSlide[];
  /** Names the carousel for screen readers. */
  label: string;
  /** Time on each slide while auto-advancing. */
  intervalMs?: number;
  className?: string;
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const SWIPE_MIN = 40;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    try {
      return window.matchMedia(REDUCED_MOTION).matches;
    } catch {
      return false;
    }
  });
  useEffect(() => {
    let query: MediaQueryList;
    try {
      query = window.matchMedia(REDUCED_MOTION);
    } catch {
      return;
    }
    const onChange = () => setReduced(query.matches);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

const CONTROL =
  'inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-cp border border-cp-border bg-transparent text-cp-muted transition-colors duration-200 hover:bg-cp-card hover:text-cp-text';

/**
 * Rotating product previews with a caption under each.
 *
 * - Advances by itself every `intervalMs`; stops while the pointer is over it,
 *   while anything inside has keyboard focus, while the tab is hidden, after
 *   "Pause", and never starts when the device asks for reduced motion.
 * - Previous / next buttons, one dot per slide, Left / Right arrow keys, and a
 *   sideways swipe on touch screens.
 * - The caption is a polite live region whenever the carousel is not moving by
 *   itself, so a change the person made is announced and the timer is not.
 */
export function PreviewCarousel({ slides, label, intervalMs = 6000, className = '' }: PreviewCarouselProps) {
  const count = slides.length;
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const captionId = useId();

  const current = Math.min(index, Math.max(0, count - 1));
  const go = useCallback((to: number) => setIndex(((to % count) + count) % count), [count]);

  const rotating = count > 1 && !reducedMotion && !userPaused && !hovered && !focused;

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      setIndex((value) => (value + 1) % count);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [rotating, count, intervalMs]);

  const slide = slides[current];
  if (!slide) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      go(current - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      go(current + 1);
    }
  };

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    const touch = event.changedTouches[0];
    touchStart.current = null;
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) <= Math.abs(dy)) return;
    go(dx < 0 ? current + 1 : current - 1);
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      data-rotating={rotating ? 'true' : 'false'}
      className={`min-w-0 ${className}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
      onKeyDown={onKeyDown}
    >
      <div
        role="group"
        aria-roledescription="slide"
        aria-label={`${current + 1} of ${count}: ${slide.title}`}
        aria-describedby={captionId}
        data-slide={slide.id}
        className="touch-pan-y"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div key={slide.id} className="h-[400px] motion-safe:animate-fade-in sm:h-[384px]">
          {slide.render()}
        </div>
      </div>

      {count > 1 && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center">
            {slides.map((item, dot) => (
              <button
                key={item.id}
                type="button"
                aria-label={`Show preview ${dot + 1} of ${count}: ${item.title}`}
                aria-current={dot === current ? 'true' : undefined}
                onClick={() => go(dot)}
                className="flex h-10 w-8 cursor-pointer items-center justify-center border-0 bg-transparent p-0"
              >
                <i
                  aria-hidden="true"
                  className={`block h-1.5 rounded-full transition-all duration-200 motion-reduce:transition-none ${
                    dot === current ? 'w-[18px] bg-cp-accent' : 'w-1.5 bg-cp-border-strong'
                  }`}
                />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {!reducedMotion && (
              <button
                type="button"
                aria-label={userPaused ? 'Play automatic rotation' : 'Pause automatic rotation'}
                onClick={() => setUserPaused((value) => !value)}
                className={`${CONTROL} w-auto px-3 text-[13px] font-medium`}
              >
                {userPaused ? 'Play' : 'Pause'}
              </button>
            )}
            <button type="button" aria-label="Previous preview" onClick={() => go(current - 1)} className={CONTROL}>
              <AppIcon name="chevronDown" size={16} color="currentColor" className="rotate-90" />
            </button>
            <button type="button" aria-label="Next preview" onClick={() => go(current + 1)} className={CONTROL}>
              <AppIcon name="chevronDown" size={16} color="currentColor" className="-rotate-90" />
            </button>
          </div>
        </div>
      )}

      <div id={captionId} aria-live={rotating ? 'off' : 'polite'} aria-atomic="true" className="mt-3 min-h-[92px] sm:min-h-[72px]">
        <div className="text-base font-medium text-cp-text">{slide.title}</div>
        <p className="m-0 mt-1 text-sm leading-[1.55] text-cp-muted">{slide.body}</p>
      </div>
    </section>
  );
}
