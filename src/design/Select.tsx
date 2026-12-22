import type { SelectHTMLAttributes } from 'react';
import { AppIcon } from '@/design/Icons';

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  /** `md` is 40px tall on touch screens and 36px from `md` up; `sm` is 40px / 32px. */
  size?: 'sm' | 'md';
  /** Classes for the wrapper (width, margins). */
  wrapperClassName?: string;
}

/**
 * A native select drawn the same in every browser. The browser's own arrow is
 * switched off and ours sits in padding reserved for it, so the chosen text
 * can never run under the arrow or sit off its line; text that does not fit
 * the width ends in an ellipsis instead of overlapping what is next to it.
 */
export function Select({ size = 'md', className = '', wrapperClassName = '', children, ...props }: SelectProps) {
  const height = size === 'sm' ? 'h-10 md:h-8' : 'h-10 md:h-9';
  return (
    <span className={`relative inline-flex min-w-0 max-w-full ${wrapperClassName}`}>
      <select
        {...props}
        className={`${height} min-w-0 max-w-full cursor-pointer appearance-none truncate rounded-cp border border-cp-border bg-cp-canvas py-0 pl-3 pr-9 text-[13px] leading-normal text-cp-text hover:border-cp-border-strong focus:border-cp-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      >
        {children}
      </select>
      <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-cp-muted">
        <AppIcon name="chevronDown" size={12} color="currentColor" />
      </span>
    </span>
  );
}
