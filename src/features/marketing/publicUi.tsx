import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/design/BrandMark';
import { Logo } from '@/design/Logo';
import { usePublicInstitutions } from '@/features/marketing/usePublicInstitutions';
import {
  LOGO_PROVIDER,
  TRADEMARK_NOTE,
  connectsTo,
  type FeatureStatus,
} from '@/features/marketing/landingContent';

/** Shared pieces of the public pages (home, privacy, sign-in, sign-up). */

const BTN = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-cp px-6 text-[15px] font-medium transition-colors duration-200';
export const btnPrimaryClass = `${BTN} bg-cp-accent text-white hover:opacity-90`;
export const btnSecondaryClass = `${BTN} border border-cp-border bg-transparent text-cp-text hover:bg-cp-card`;
/** Text link with a 40px touch target. */
export const quietLinkClass =
  'inline-flex min-h-10 items-center rounded-cp px-2 text-sm text-cp-muted hover:text-cp-text';

export const sectionClass = 'mx-auto w-full max-w-cp px-4 sm:px-8';

export function Eyebrow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`text-xs font-medium uppercase tracking-[0.06em] text-cp-muted ${className}`}>{children}</div>
  );
}

const STATUS: Record<FeatureStatus, { label: string; text: string; dot: string }> = {
  live: { label: 'Live', text: 'text-cp-gain', dot: 'bg-cp-gain' },
  soon: { label: 'Coming soon', text: 'text-cp-muted', dot: 'bg-cp-muted' },
};

/** Status as a 6px dot plus a short label. */
export function StatusLabel({ status, label }: { status: FeatureStatus; label?: string }) {
  const s = STATUS[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] font-medium uppercase tracking-[0.06em] ${s.text}`}
    >
      <i aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${s.dot}`} />
      {label ?? s.label}
    </span>
  );
}

/** Brand on the left (links home), page actions on the right. */
export function PublicHeader({ children }: { children?: ReactNode }) {
  return (
    <header className={`${sectionClass} flex items-center justify-between gap-3 py-4 sm:py-5`}>
      <Link
        to="/"
        aria-label="CapitalPulse home"
        className="flex min-h-10 min-w-0 items-center gap-2.5 text-cp-text no-underline"
      >
        <BrandMark accent="var(--cp-accent)" />
        <span className="truncate text-[19px] font-medium tracking-[-0.01em]">CapitalPulse</span>
      </Link>
      <div className="flex shrink-0 items-center gap-1 sm:gap-3">{children}</div>
    </header>
  );
}

/** Most institutions the "Connects to" row shows: one line on desktop, a neat wrap on phones. */
export const CONNECTS_TO_MAX = 6;

/**
 * "Connects to" row: institution logos from the public API in a quiet style
 * (grey and dimmed until hovered), each next to its name. Until the list
 * loads, and whenever it cannot, the built-in names show with their initial.
 * `compact` shows tiles only (names stay for screen readers).
 */
export function ConnectsToList({ compact = false }: { compact?: boolean }) {
  const loaded = usePublicInstitutions();
  const items: { name: string; logoUrl: string | null }[] =
    loaded?.slice(0, CONNECTS_TO_MAX) ?? connectsTo.map((name) => ({ name, logoUrl: null }));
  return (
    <ul
      className={`m-0 min-w-0 list-none items-center p-0 ${
        compact
          ? 'flex flex-wrap gap-2'
          : // Phones: two tidy columns. Wider: one line; a name that does not fit drops out of sight, never half-cut.
            'grid grid-cols-2 gap-x-4 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-6 lg:h-8 lg:overflow-hidden'
      }`}
    >
      {items.map(({ name, logoUrl }) => (
        <li
          key={name}
          title={name}
          className="group flex min-w-0 items-center gap-2 text-[13px] font-medium text-cp-muted"
        >
          <Logo
            src={logoUrl}
            name={name}
            size={compact ? 'sm' : 'md'}
            outlined
            className="opacity-70 grayscale transition-[filter,opacity] duration-200 group-hover:opacity-100 group-hover:grayscale-0 motion-reduce:transition-none"
          />
          <span className={compact ? 'sr-only' : 'min-w-0 truncate sm:max-w-[11rem]'}>{name}</span>
        </li>
      ))}
    </ul>
  );
}

/** Trademark note for public pages that show institution names or logos. */
export function TrademarkNote({ className = '' }: { className?: string }) {
  return (
    <div className={`text-xs leading-relaxed text-cp-muted ${className}`}>
      <p className="m-0">{TRADEMARK_NOTE}</p>
      <a
        href={LOGO_PROVIDER.href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-10 items-center text-cp-accent hover:underline"
      >
        Logos provided by {LOGO_PROVIDER.label}
      </a>
    </div>
  );
}
