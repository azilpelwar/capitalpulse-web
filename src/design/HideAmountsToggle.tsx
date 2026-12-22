import { useAmountsHidden } from '@/contexts/useAmountsHidden';
import { AppIcon } from '@/design/Icons';

interface HideAmountsToggleProps {
  /** `header` (default): bordered button, 36px (40px touch target below `md`). `inline`: bare icon beside a headline amount. */
  variant?: 'header' | 'inline';
  size?: number;
  /** `end`: line the tooltip up with the button's right edge, for a button at the edge of the screen. */
  tooltipAlign?: 'center' | 'end';
  className?: string;
}

/**
 * Eye button that hides every money amount in the app (privacy mode for
 * showing the screen to someone). Shows "Toggle privacy  I" on hover/focus.
 */
export function HideAmountsToggle({ variant = 'header', size = 18, tooltipAlign = 'center', className = '' }: HideAmountsToggleProps) {
  const { hidden, toggle } = useAmountsHidden();
  const label = hidden ? 'Show amounts' : 'Hide amounts';
  const base =
    variant === 'header'
      ? 'h-10 w-10 md:h-9 md:w-9 rounded-cp border border-cp-border hover:bg-cp-canvas'
      : 'h-8 w-8 rounded-full hover:bg-cp-canvas';

  return (
    <span className={`group relative inline-flex ${className}`}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={hidden}
        aria-keyshortcuts="I"
        onClick={toggle}
        className={`inline-flex items-center justify-center bg-transparent text-cp-muted transition-colors duration-200 hover:text-cp-text ${base}`}
      >
        {/* Slashed eye while amounts are visible = "click to hide", like the reference apps. */}
        <AppIcon name={hidden ? 'eye' : 'eyeOff'} size={size} color="currentColor" />
      </button>
      <span
        role="tooltip"
        className={`pointer-events-none absolute top-full z-50 mt-2 ${
          tooltipAlign === 'end' ? 'right-0' : 'left-1/2 -translate-x-1/2'
        } whitespace-nowrap rounded-full border border-cp-border bg-cp-card px-3 py-1.5 text-xs font-medium text-cp-text opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 flex items-center gap-2`}
      >
        Toggle privacy
        <kbd className="rounded bg-cp-canvas border border-cp-border px-1.5 text-[11px] font-medium text-cp-muted">I</kbd>
      </span>
    </span>
  );
}
