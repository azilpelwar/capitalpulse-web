import { useCallback, useRef, type RefCallback } from 'react';

/** Scrolling down to within this many px of the end starts following again (D8). */
const RESUME_PX = 40;

export type StickToBottom = {
  /** The scrolling message list. */
  listRef: RefCallback<HTMLDivElement>;
  /** The content inside it. Observed so late-sizing charts still follow. */
  contentRef: RefCallback<HTMLDivElement>;
  /** Follow the end again (a new question, another conversation). */
  follow: () => void;
  /** Go to the end, unless the reader scrolled away from it. */
  scrollToBottom: () => void;
};

/**
 * Keeps a growing message list at its end until the reader scrolls up, and
 * again once they scroll back down to the end.
 *
 * It tracks intent, not the distance after a render: a chart can grow the list
 * by a screenful in one frame, and that is not the reader leaving the end.
 *
 * The refs are callbacks because the list comes and goes while the chat lives
 * on (the Ask AI drawer mounts it each time it opens). An effect that ran once
 * with the chat would find no list and never listen to it.
 */
export function useStickToBottom(): StickToBottom {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const stickRef = useRef(true);
  /** Last position we know of. A scroll event at this position is our own. */
  const lastTopRef = useRef(0);

  const follow = useCallback(() => {
    stickRef.current = true;
  }, []);

  const scrollToBottom = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !stickRef.current || typeof scroller.scrollTo !== 'function') return;
    // Instant while following. Smooth restarts on every delta and loses the
    // bottom when a chart or the chip row lands in one frame.
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'auto' });
    lastTopRef.current = scroller.scrollTop;
  }, []);

  const listRef = useCallback<RefCallback<HTMLDivElement>>(
    (scroller) => {
      if (!scroller) return undefined;
      scrollerRef.current = scroller;
      lastTopRef.current = scroller.scrollTop;
      // A list that just appeared starts at the end of the conversation.
      stickRef.current = true;
      scrollToBottom();

      /** The reader asked to go up. With nothing above there is nothing to leave. */
      const release = () => {
        if (scroller.scrollTop > 0) stickRef.current = false;
      };

      const onScroll = () => {
        const top = scroller.scrollTop;
        const last = lastTopRef.current;
        lastTopRef.current = top;
        const fromBottom = scroller.scrollHeight - top - scroller.clientHeight;
        if (top < last) {
          // Up, by any means (scrollbar, keyboard, momentum). When a row shrinks
          // the browser also moves the list up, but then it rests at the very end.
          if (fromBottom > 1) stickRef.current = false;
        } else if (top > last && fromBottom <= RESUME_PX) {
          // Only a move down resumes. A small first step up is still near the end.
          stickRef.current = true;
        }
      };

      // These come before the scroll they cause, so the next piece of the answer
      // cannot pull the list back down in between.
      const onWheel = (event: WheelEvent) => {
        if (event.deltaY < 0 && !event.ctrlKey) release();
      };

      let lastTouchY: number | null = null;
      const onTouchStart = (event: TouchEvent) => {
        lastTouchY = event.touches[0]?.clientY ?? null;
      };
      const onTouchMove = (event: TouchEvent) => {
        const y = event.touches[0]?.clientY;
        if (y == null || lastTouchY == null) return;
        // Finger moving down scrolls the content upward.
        if (y > lastTouchY + 2) release();
        lastTouchY = y;
      };

      const onKeyDown = (event: KeyboardEvent) => {
        const target = event.target;
        if (
          target instanceof HTMLTextAreaElement ||
          target instanceof HTMLInputElement ||
          target instanceof HTMLSelectElement ||
          (target instanceof HTMLElement && target.isContentEditable)
        ) {
          return;
        }
        if (event.key === 'PageUp' || event.key === 'ArrowUp' || event.key === 'Home') release();
      };

      scroller.addEventListener('scroll', onScroll);
      scroller.addEventListener('wheel', onWheel, { passive: true });
      scroller.addEventListener('touchstart', onTouchStart, { passive: true });
      scroller.addEventListener('touchmove', onTouchMove, { passive: true });
      scroller.addEventListener('keydown', onKeyDown);

      return () => {
        scroller.removeEventListener('scroll', onScroll);
        scroller.removeEventListener('wheel', onWheel);
        scroller.removeEventListener('touchstart', onTouchStart);
        scroller.removeEventListener('touchmove', onTouchMove);
        scroller.removeEventListener('keydown', onKeyDown);
        if (scrollerRef.current === scroller) scrollerRef.current = null;
      };
    },
    [scrollToBottom],
  );

  const contentRef = useCallback<RefCallback<HTMLDivElement>>(
    (content) => {
      if (!content || typeof ResizeObserver === 'undefined') return undefined;
      const observer = new ResizeObserver(() => scrollToBottom());
      observer.observe(content);
      return () => observer.disconnect();
    },
    [scrollToBottom],
  );

  return { listRef, contentRef, follow, scrollToBottom };
}
