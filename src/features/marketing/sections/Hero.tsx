import { useNavigate } from 'react-router-dom';
import type { LandingChromeProps } from '@/features/marketing/sections/types';
import { useAuth } from '@/contexts/useAuth';
import { ThemeToggle } from '@/design/ThemeToggle';
import { heroTrustLine } from '@/features/marketing/landingContent';
import { NetWorthPreview } from '@/features/marketing/previews';
import {
  Eyebrow,
  PublicHeader,
  btnPrimaryClass,
  btnSecondaryClass,
  sectionClass,
} from '@/features/marketing/publicUi';

export function Hero({ mounted, handleJoinWaitlist }: LandingChromeProps) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const signInLabel = isAuthenticated ? 'Open dashboard' : 'Sign in';
  const handleSignIn = () => navigate(isAuthenticated ? '/overview' : '/login');

  return (
    <>
      <PublicHeader>
        <ThemeToggle className="sm:hidden" />
        <ThemeToggle showLabel className="hidden sm:inline-flex" />
        <button
          type="button"
          onClick={handleSignIn}
          className="inline-flex min-h-10 items-center rounded-cp px-2 text-sm font-medium text-cp-text hover:text-cp-accent"
        >
          {signInLabel}
        </button>
        <button
          type="button"
          onClick={handleJoinWaitlist}
          className="hidden min-h-10 items-center rounded-cp border border-cp-border px-4 text-sm font-medium text-cp-text hover:bg-cp-card sm:inline-flex"
        >
          Join waitlist
        </button>
      </PublicHeader>

      <section
        className={`${sectionClass} grid items-center gap-10 pb-12 pt-8 sm:pt-14 lg:grid-cols-[1.1fr_1fr] lg:gap-16`}
      >
        <div className="min-w-0">
          <Eyebrow>Multi-currency family wealth</Eyebrow>
          <h1 className="mt-3.5 text-pretty text-[clamp(32px,5vw,46px)] font-medium leading-[1.12] tracking-[-0.02em]">
            Your family&rsquo;s wealth, in every currency, as one number you can trust.
          </h1>
          <p className="mb-7 mt-5 max-w-[520px] text-[17px] leading-[1.65] text-cp-muted">
            CapitalPulse connects your real brokerage accounts and gives you one consolidated net worth in
            your own currency, plus an AI you can ask anything about your portfolio.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <button type="button" onClick={handleJoinWaitlist} className={btnPrimaryClass}>
              Join the waitlist
            </button>
            <button
              type="button"
              onClick={() => document.getElementById('product-tour')?.scrollIntoView({ behavior: 'smooth' })}
              className={btnSecondaryClass}
            >
              <span aria-hidden="true">▶</span> Watch the tour
            </button>
          </div>
          <p className="mt-5 text-[13px] leading-relaxed text-cp-muted">{heroTrustLine}</p>
        </div>

        <div
          className={`min-w-0 transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none ${
            mounted ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
          }`}
        >
          <NetWorthPreview />
          <p className="mt-2 text-right text-[11px] text-cp-muted">Sample data</p>
        </div>
      </section>
    </>
  );
}
