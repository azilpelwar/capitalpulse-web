import type { ReactNode } from 'react';

/**
 * Quiet authenticated page shell — canvas background, max-width content.
 */
interface PageShellProps {
  children?: ReactNode;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  contentClassName?: string;
  /** One slim header line, so the page's own content starts higher. */
  compact?: boolean;
}

export function PageShell({
  children,
  title,
  description,
  actions,
  className = '',
  contentClassName = '',
  compact = false,
}: PageShellProps) {
  return (
    <div className={`min-h-screen min-w-0 bg-cp-canvas animate-fade-in ${className}`}>
      {(title || actions) && (
        <header className="border-b border-cp-border bg-cp-card">
          <div
            className={`max-w-cp mx-auto px-4 sm:px-6 flex justify-between ${
              compact ? 'items-center gap-3 py-2.5 sm:py-3' : 'flex-wrap items-start gap-4 py-5 sm:py-6'
            }`}
          >
            <div className="min-w-0">
              {title && (
                <h1 className={`${compact ? 'm-0 text-[22px]' : 'text-[26px] sm:text-[30px]'} font-medium text-cp-text tracking-tight`}>
                  {title}
                </h1>
              )}
              {description && (
                <p className={compact ? 'm-0 hidden text-[13px] text-cp-muted lg:block' : 'mt-1.5 text-[15px] text-cp-muted leading-relaxed max-w-2xl'}>
                  {description}
                </p>
              )}
            </div>
            {actions && <div className={`flex items-center gap-2 ${compact ? 'shrink-0' : 'min-w-0 max-w-full flex-wrap'}`}>{actions}</div>}
          </div>
        </header>
      )}
      <div className={`max-w-cp mx-auto px-4 sm:px-6 ${compact ? 'py-4 sm:py-5' : 'py-6 sm:py-8'} ${contentClassName}`}>{children}</div>
    </div>
  );
}

export default PageShell;
