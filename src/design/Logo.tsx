import { useState } from 'react';

export type LogoSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZES: Record<LogoSize, { box: number; radius: number; font: number; pad: number }> = {
  xs: { box: 18, radius: 5, font: 10, pad: 1 },
  sm: { box: 24, radius: 7, font: 11, pad: 2 },
  md: { box: 32, radius: 8, font: 12, pad: 3 },
  lg: { box: 36, radius: 9, font: 14, pad: 4 },
};

/** Only https logo URLs are rendered; anything else falls back to the letter. */
export function safeLogoUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** First letter or digit of a name, upper-cased; "?" when there is none. */
export function logoInitial(name: string | null | undefined): string {
  const match = String(name ?? '').match(/[\p{L}\p{N}]/u);
  return match ? match[0].toUpperCase() : '?';
}

interface LogoProps {
  /** Logo image URL (security `logo_url`, institution logo). Missing, non-https or broken: the initial shows. */
  src?: string | null;
  /** Name of the company, fund or institution; its initial is the fallback. */
  name: string | null | undefined;
  size?: LogoSize;
  /** Quiet variant for public pages: card fill, hairline, muted initial. */
  outlined?: boolean;
  className?: string;
}

/**
 * Company / institution logo with a neutral initial-letter fallback.
 * Decorative: the name is always printed next to it.
 */
export function Logo({ src, name, size = 'md', outlined = false, className = '' }: LogoProps) {
  const url = safeLogoUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const s = SIZES[size];
  const box = { width: s.box, height: s.box, borderRadius: s.radius };

  if (url != null && failedSrc !== url) {
    return (
      <span
        data-logo="image"
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-cp-border bg-cp-logo-tile ${className}`}
        style={box}
      >
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
          style={{ padding: s.pad }}
          onError={() => setFailedSrc(url)}
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      data-logo="initial"
      className={`inline-flex shrink-0 items-center justify-center border border-cp-border font-medium text-cp-muted ${
        outlined ? 'bg-cp-card' : 'bg-cp-canvas'
      } ${className}`}
      style={{ ...box, fontSize: s.font, lineHeight: 1 }}
    >
      {logoInitial(name)}
    </span>
  );
}
