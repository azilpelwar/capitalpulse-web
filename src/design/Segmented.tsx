import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { AppIcon, type AppIconName } from '@/design/Icons';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: AppIconName;
  /** Accessible name when the label is not plain text (icon only, abbreviations). */
  ariaLabel?: string;
  disabled?: boolean;
}

interface SegmentedProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Names the group for screen readers ("Range", "View"). */
  ariaLabel: string;
  size?: 'sm' | 'md';
  /** Stretch to the container and share the width equally. */
  fullWidth?: boolean;
  className?: string;
}

/**
 * Segmented control (single choice). A radio group: Tab reaches the selected
 * segment, arrow keys / Home / End move and select. On narrow screens it never
 * pushes the page wider; segments scroll inside the control instead.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  fullWidth = false,
  className = '',
}: SegmentedProps<T>) {
  const groupRef = useRef<HTMLDivElement>(null);
  const enabled = options.filter((option) => !option.disabled);
  const hasSelection = enabled.some((option) => option.value === value);

  const select = (next: SegmentedOption<T> | undefined) => {
    if (!next) return;
    if (next.value !== value) onChange(next.value);
    const node = groupRef.current?.querySelector<HTMLButtonElement>(
      `[data-segment="${CSS.escape(next.value)}"]`,
    );
    node?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (enabled.length === 0) return;
    const current = Math.max(0, enabled.findIndex((option) => option.value === value));
    let target: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') target = (current + 1) % enabled.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') target = (current - 1 + enabled.length) % enabled.length;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = enabled.length - 1;
    if (target === null) return;
    event.preventDefault();
    select(enabled[target]);
  };

  const pad = size === 'sm' ? 'min-h-8 px-2.5 text-xs' : 'min-h-9 px-3 text-[13px]';

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={`${fullWidth ? 'flex w-full' : 'inline-flex'} max-w-full gap-0.5 overflow-x-auto rounded-cp border border-cp-border p-0.5 [scrollbar-width:none] ${className}`}
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        // Roving tabindex: the selected segment is the tab stop (the first one when nothing is selected).
        const tabStop = selected || (!hasSelection && enabled[0]?.value === option.value);
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={option.ariaLabel}
            disabled={option.disabled}
            tabIndex={tabStop ? 0 : -1}
            data-segment={option.value}
            data-index={index}
            onClick={() => select(option)}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${pad} ${
              fullWidth ? 'flex-1' : ''
            } ${
              selected
                ? 'bg-cp-accent-soft text-cp-accent'
                : 'bg-transparent text-cp-muted hover:text-cp-text'
            }`}
          >
            {option.icon && <AppIcon name={option.icon} size={15} color="currentColor" />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
