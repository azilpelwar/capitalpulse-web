import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';

interface Dropdown {
  open: boolean;
  toggle: () => void;
  /** Close and give the focus back to the button. */
  close: () => void;
  /** On the element that holds the button and the panel. */
  root: RefObject<HTMLDivElement | null>;
  trigger: RefObject<HTMLButtonElement | null>;
  onKeyDown: (event: KeyboardEvent) => void;
}

/** A panel over the page: a press outside it or Escape closes it. */
export function useDropdown(): Dropdown {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  return {
    open,
    toggle: () => setOpen((now) => !now),
    close,
    root,
    trigger,
    onKeyDown: (event) => {
      if (event.key === 'Escape' && open) close();
    },
  };
}
