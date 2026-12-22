import type { LandingChromeProps } from '@/features/marketing/sections/types';
import { btnPrimaryClass, btnSecondaryClass } from '@/features/marketing/publicUi';

type FinalCtaProps = Pick<LandingChromeProps, 'handleJoinWaitlist' | 'scrollToHow'>;

export function FinalCta({ handleJoinWaitlist, scrollToHow }: FinalCtaProps) {
  return (
    <section aria-labelledby="final-cta-title" className="mx-auto w-full max-w-[880px] px-4 pb-20 sm:px-8">
      <div className="rounded-cp-lg border border-cp-border bg-cp-card px-5 py-10 text-center sm:px-10 sm:py-14">
        <h2
          id="final-cta-title"
          className="mb-3.5 text-pretty text-[26px] font-medium leading-tight tracking-[-0.01em] sm:text-[32px]"
        >
          See your whole portfolio, in your own currency.
        </h2>
        <p className="mx-auto mb-7 mt-0 max-w-[440px] text-base leading-[1.6] text-cp-muted">
          Join the waitlist and be among the first to connect accounts with read-only access. Your data
          stays yours.
        </p>
        <div className="mb-5 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
          <button type="button" onClick={handleJoinWaitlist} className={btnPrimaryClass}>
            Join the waitlist — it’s free
          </button>
          <button type="button" onClick={scrollToHow} className={btnSecondaryClass}>
            See how it works
          </button>
        </div>
        <div className="text-[13px] text-cp-muted">No credit card required · Early access for waitlist members</div>
      </div>
    </section>
  );
}
