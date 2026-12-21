import type { ReactNode } from 'react';

interface SectionCardProps {
  title: ReactNode;
  /** One muted line under the title. */
  note?: ReactNode;
  /** Controls on the right of the title (wraps under it on a phone). */
  actions?: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
  /** Remove the body padding (tables and lists that run edge to edge). */
  flush?: boolean;
  testId?: string;
}

/** Card with a heading: hairline, radius 12, no shadow. */
export function SectionCard({ title, note, actions, children, id, className = '', flush = false, testId }: SectionCardProps) {
  return (
    <section
      id={id}
      data-testid={testId}
      className={`min-w-0 scroll-mt-20 rounded-cp-md border border-cp-border bg-cp-card ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pt-4 sm:px-5 sm:pt-5">
        <div className="min-w-0">
          <h2 className="m-0 text-base font-medium tracking-tight text-cp-text">{title}</h2>
          {note ? <p className="m-0 mt-0.5 text-[13px] text-cp-muted">{note}</p> : null}
        </div>
        {actions ? <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      <div className={flush ? 'pt-3' : 'px-4 pb-4 pt-3 sm:px-5 sm:pb-5'}>{children}</div>
    </section>
  );
}
