import type { ReactNode } from 'react';

export type FlagTone = 'neutral' | 'gain' | 'loss' | 'accent';

const DOT: Record<FlagTone, string> = {
  neutral: 'bg-cp-muted',
  gain: 'bg-cp-gain',
  loss: 'bg-cp-loss',
  accent: 'bg-cp-accent',
};

interface FlagProps {
  children: ReactNode;
  tone?: FlagTone;
  /** Hide the dot for a plain tag ("Optional"). */
  dot?: boolean;
  className?: string;
}

/**
 * Status / note tag: 6px dot plus label, radius 6, hairline border.
 * The tone colours the dot only; the label stays muted text.
 */
export function Flag({ children, tone = 'neutral', dot = true, className = '' }: FlagProps) {
  return (
    <span
      data-tone={tone}
      className={`inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-md border border-cp-border bg-cp-canvas px-2 py-0.5 text-[11px] font-medium leading-4 text-cp-muted ${className}`}
    >
      {dot && <i aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT[tone]}`} />}
      <span className="truncate">{children}</span>
    </span>
  );
}
