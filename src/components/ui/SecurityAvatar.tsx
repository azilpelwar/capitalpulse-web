import { useState } from 'react';

interface SecurityAvatarProps {
  symbol: string | undefined;
  /** Company logo URL from the API; the letter tile shows when it is missing or fails to load. */
  logoUrl?: string | null;
  className?: string;
}

/** Only our own https logo URLs are rendered; anything else falls back to the letter. */
function safeLogoUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

const SecurityAvatar = ({ symbol, logoUrl, className = '' }: SecurityAvatarProps) => {
  const src = safeLogoUrl(logoUrl);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const letter = symbol ? symbol.charAt(0).toUpperCase() : '?';
  const showLogo = src != null && failedSrc !== src;

  if (showLogo) {
    return (
      <div
        className={`w-9 h-9 shrink-0 overflow-hidden rounded-[9px] border border-cp-border bg-cp-logo-tile flex items-center justify-center ${className}`}
      >
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain p-1"
          onError={() => setFailedSrc(src)}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`w-9 h-9 shrink-0 rounded-[9px] bg-cp-canvas border border-cp-border flex items-center justify-center ${className}`}
    >
      <span className="text-sm font-medium text-cp-muted">{letter}</span>
    </div>
  );
};

export default SecurityAvatar;
