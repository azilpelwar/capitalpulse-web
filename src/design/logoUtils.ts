/** Raster or SVG image embedded in the URL itself (an `<img>` never runs scripts inside it). */
const INLINE_IMAGE = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml)[;,]/i;

/** Only https and inline-image logo URLs are rendered; anything else falls back to the letter. */
export function safeLogoUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (INLINE_IMAGE.test(url)) return url;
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
