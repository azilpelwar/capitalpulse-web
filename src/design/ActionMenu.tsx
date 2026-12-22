import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface ActionMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
}

interface ActionMenuProps {
  /** Accessible name of the button, also its tooltip ("Export", "More actions"). */
  label: string;
  /** The button's icon. The button has no visible text. */
  icon: ReactNode;
  items: readonly ActionMenuItem[];
  /** Which edge of the button the menu lines up with. */
  align?: 'left' | 'right';
  disabled?: boolean;
  /** Shows a spinner in place of the icon. */
  busy?: boolean;
  className?: string;
}

/**
 * Icon button that opens a small menu of actions. Keyboard: Enter, Space or
 * ArrowDown opens it; arrows, Home and End move; Escape closes and returns
 * focus to the button; Tab leaves and closes. 40px button and rows on touch
 * screens. The menu never grows wider than the screen.
 */
export function ActionMenu({ label, icon, items, align = 'right', disabled, busy, className = '' }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent | MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const enabledItems = () =>
    [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])];

  // Focus the first action when the menu opens.
  useEffect(() => {
    if (open) enabledItems()[0]?.focus();
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const list = enabledItems();
    const index = list.indexOf(document.activeElement as HTMLButtonElement);
    const move = (next: number) => {
      event.preventDefault();
      list[(next + list.length) % list.length]?.focus();
    };
    if (event.key === 'ArrowDown') move(index + 1);
    else if (event.key === 'ArrowUp') move(index - 1);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(list.length - 1);
    else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'Tab') setOpen(false);
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={ICON_BUTTON_CLASS}
      >
        {busy ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : (
          icon
        )}
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          className={`absolute top-full z-30 mt-1 min-w-[11rem] max-w-[calc(100vw-2rem)] rounded-cp border border-cp-border bg-cp-card p-1 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                close(true);
                item.onSelect();
              }}
              className="flex min-h-10 w-full items-center gap-2.5 whitespace-nowrap rounded-lg bg-transparent px-2.5 text-left text-sm text-cp-text hover:bg-cp-canvas focus-visible:bg-cp-canvas disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9"
            >
              {item.icon && <span className="flex shrink-0 text-cp-muted">{item.icon}</span>}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Square icon-only button: 40px (a touch target) at every width. Give it an `aria-label` and a `title`. */
export const ICON_BUTTON_CLASS =
  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-cp border border-cp-border bg-transparent text-cp-text transition-colors duration-150 hover:border-cp-border-strong hover:bg-cp-canvas disabled:cursor-not-allowed disabled:opacity-50';
