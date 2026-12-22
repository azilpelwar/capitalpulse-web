import { useMemo } from 'react';
import type { CatalogEntry } from '@/features/connections/catalog';
import { useCatalog } from '@/features/connections/useCatalog';

/** Compare names without regard to case or spacing. */
const normKey = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** Trailing card or account number: "Name ••1234", "Name (...1234)", "Name ending in 1234", "Name x1234". */
const MASK_SUFFIX = /[\s(-]*(?:[•·*.]{2,}|x{1,4}|ending(?: in)?|#)\s*\d{2,6}\)?\s*$/i;

/**
 * Words of a name: lower case, accents and punctuation dropped, a trailing
 * masked account number left out. "RBC Royal Bank ••1234" -> rbc, royal, bank.
 */
export function institutionTokens(value: string | null | undefined): string[] {
  return String(value ?? '')
    .replace(MASK_SUFFIX, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/** Position of `phrase` as whole consecutive words inside `words`, or -1. */
function phraseIndex(words: readonly string[], phrase: readonly string[]): number {
  if (phrase.length === 0 || phrase.length > words.length) return -1;
  for (let i = 0; i + phrase.length <= words.length; i += 1) {
    if (phrase.every((word, j) => words[i + j] === word)) return i;
  }
  return -1;
}

export type InstitutionLogoLookup = (institution: string | null | undefined) => string | undefined;

/**
 * Logo lookup over catalog entries. In order:
 * 1. the name, id or an alias, compared without case or spacing (as before);
 * 2. the same without punctuation, accents or a trailing masked number, so a
 *    card label such as "Name ••1234" finds "Name";
 * 3. a catalog name or alias found as whole words inside the given name (a
 *    long legal name, a product name after the bank's), the longest one
 *    winning. One short word only counts at the start of the name;
 * 4. the given name found as whole words inside exactly one entry's names.
 * Nothing found, or more than one entry equally likely: undefined, and `Logo`
 * shows the initial.
 */
export function institutionLogoLookup(entries: readonly CatalogEntry[]): InstitutionLogoLookup {
  const exact = new Map<string, string>();
  const byWords = new Map<string, string>();
  const phrases: { words: string[]; logoUrl: string; entry: number }[] = [];
  entries.forEach((entry, index) => {
    if (!entry.logoUrl) return;
    for (const name of [entry.name, entry.id, ...(entry.aliases ?? [])]) {
      const key = normKey(name);
      if (key && !exact.has(key)) exact.set(key, entry.logoUrl);
      const words = institutionTokens(name);
      if (words.length === 0) continue;
      const joined = words.join(' ');
      if (!byWords.has(joined)) byWords.set(joined, entry.logoUrl);
      phrases.push({ words, logoUrl: entry.logoUrl, entry: index });
    }
  });

  const cache = new Map<string, string | undefined>();
  const find = (institution: string): string | undefined => {
    const direct = exact.get(normKey(institution));
    if (direct) return direct;
    const words = institutionTokens(institution);
    if (words.length === 0) return undefined;
    const joined = words.join(' ');
    const sameWords = byWords.get(joined);
    if (sameWords) return sameWords;

    let best: { length: number; logoUrl: string; entry: number } | null = null;
    let tied = false;
    for (const phrase of phrases) {
      const at = phraseIndex(words, phrase.words);
      if (at < 0) continue;
      const length = phrase.words.join(' ').length;
      // One short word ("td", "bmo") is only trusted where a name starts.
      if (phrase.words.length === 1 && (length < 2 || (length < 4 && at !== 0))) continue;
      if (!best || length > best.length) {
        best = { length, logoUrl: phrase.logoUrl, entry: phrase.entry };
        tied = false;
      } else if (length === best.length && phrase.entry !== best.entry) {
        tied = true;
      }
    }
    if (best) return tied ? undefined : best.logoUrl;

    if (joined.length < 3) return undefined;
    const containing = new Map<number, string>();
    for (const phrase of phrases) {
      if (phraseIndex(phrase.words, words) >= 0) containing.set(phrase.entry, phrase.logoUrl);
    }
    return containing.size === 1 ? [...containing.values()][0] : undefined;
  };

  return (institution) => {
    const key = String(institution ?? '');
    if (!key.trim()) return undefined;
    if (!cache.has(key)) cache.set(key, find(key));
    return cache.get(key);
  };
}

/**
 * Shared by Holdings, Overview and Spending.
 * Institution logos from the connections catalog (`GET /connections/catalog`),
 * looked up by institution name, alias or a label that contains one (see
 * `institutionLogoLookup`). A secondary request: while it loads, or if it
 * fails, every lookup is undefined and `Logo` shows the initial.
 */
export function useInstitutionLogos(): InstitutionLogoLookup {
  const { entries } = useCatalog();
  return useMemo(() => institutionLogoLookup(entries), [entries]);
}
