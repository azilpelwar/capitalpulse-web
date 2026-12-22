import { Link } from 'react-router-dom';
import { BrandMark } from '@/design/BrandMark';
import { TrademarkNote, quietLinkClass, sectionClass } from '@/features/marketing/publicUi';

interface FooterProps {
  /** Show the trademark note (pages that list institution names or logos). */
  trademarkNote?: boolean;
}

/** Quiet footer for the public pages. */
export function Footer({ trademarkNote = true }: FooterProps) {
  return (
    <footer className={`${sectionClass} pb-8`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-cp-border pt-5">
        <div className="flex items-center gap-2">
          <BrandMark accent="var(--cp-accent)" size={22} iconSize={12} radius={6} />
          <span className="text-[13px] font-medium text-cp-muted">CapitalPulse</span>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-2">
          <Link to="/privacy" className={`${quietLinkClass} no-underline`}>
            Privacy
          </Link>
          <Link to="/login" className={`${quietLinkClass} no-underline`}>
            Sign in
          </Link>
          <span className="px-2 text-[13px] text-cp-muted">© 2026 CapitalPulse</span>
        </nav>
      </div>
      {trademarkNote && <TrademarkNote className="mt-3" />}
    </footer>
  );
}
