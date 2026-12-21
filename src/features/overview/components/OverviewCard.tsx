import type { ReactNode } from 'react';

interface OverviewCardProps {
  title: string;
  /** Controls on the right of the title (range switch, "All holdings" link). */
  actions?: ReactNode;
  /** One muted line under the title. */
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
  'aria-busy'?: boolean;
}

/** Quiet card with a title row: hairline, radius 12, no shadow. */
export function OverviewCard({ title, actions, hint, children, className = '', ...rest }: OverviewCardProps) {
  return (
    <section
      aria-label={title}
      aria-busy={rest['aria-busy']}
      className={`flex min-w-0 flex-col gap-3.5 rounded-cp-md border border-cp-border bg-cp-card p-4 sm:p-5 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 className="m-0 text-base font-medium tracking-tight text-cp-text">{title}</h2>
        {actions}
      </div>
      {hint && <p className="m-0 -mt-1.5 text-xs leading-5 text-cp-muted">{hint}</p>}
      {children}
    </section>
  );
}

/** 40px touch targets on phones, the regular 36px from `sm` up. */
export const SEGMENTED_TOUCH = '[&>button]:min-h-10 [&>button]:min-w-10 sm:[&>button]:min-h-9 sm:[&>button]:min-w-0';

/** Muted one-liner for a card that has nothing to draw. */
export function CardNote({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="m-0 rounded-cp border border-cp-border bg-cp-canvas px-4 py-6 text-center text-sm text-cp-muted">
      {children}
    </p>
  );
}
