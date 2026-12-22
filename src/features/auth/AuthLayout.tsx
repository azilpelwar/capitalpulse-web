import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AUTH_SLIDES } from '@/features/auth/authSlides';
import { PreviewCarousel } from '@/features/auth/PreviewCarousel';
import {
  ConnectsToList,
  Eyebrow,
  PublicHeader,
  TrademarkNote,
  quietLinkClass,
} from '@/features/marketing/publicUi';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  /** The sign-in or sign-up form (Clerk's widget). */
  children: ReactNode;
  /** Optional content below the form (e.g. Terms). */
  footer?: ReactNode;
}

/**
 * Sign-in / sign-up shell: the form first (left on desktop, top on phones),
 * product previews beside or below it. The form is never pushed down by the previews.
 */
export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-cp-canvas text-cp-text">
      <PublicHeader>
        <Link to="/" className={`${quietLinkClass} no-underline`}>
          Back to home
        </Link>
      </PublicHeader>

      <main className="mx-auto grid w-full max-w-[1040px] flex-1 items-center gap-x-[72px] gap-y-12 px-4 pb-12 pt-4 sm:px-8 sm:pt-10 lg:grid-cols-[420px_minmax(0,1fr)]">
        <div className="mx-auto w-full min-w-0 max-w-[420px]">
          <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">{title}</h1>
          <p className="mb-6 mt-2 text-[15px] leading-[1.6] text-cp-muted">{subtitle}</p>
          <div className="flex justify-center">{children}</div>
          {footer && <div className="mt-4">{footer}</div>}
        </div>

        <aside aria-label="What you get inside" className="mx-auto w-full min-w-0 max-w-[520px] lg:max-w-none">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <Eyebrow>What you get inside</Eyebrow>
            <span className="text-[11px] text-cp-muted">Sample data</span>
          </div>
          <PreviewCarousel slides={AUTH_SLIDES} label="Product previews" />
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-cp-border pt-4">
            <span className="text-xs text-cp-muted">Connects to</span>
            <ConnectsToList compact />
            <span className="text-xs text-cp-muted">and more</span>
          </div>
        </aside>
      </main>

      <footer className="mx-auto w-full max-w-[1040px] px-4 pb-8 sm:px-8">
        <div className="border-t border-cp-border pt-4">
          <TrademarkNote />
          <Link to="/privacy" className={`${quietLinkClass} -ml-2 mt-1 no-underline`}>
            Privacy Policy
          </Link>
        </div>
      </footer>
    </div>
  );
}
