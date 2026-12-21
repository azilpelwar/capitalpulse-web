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
