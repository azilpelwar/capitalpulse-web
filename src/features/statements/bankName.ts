/**
 * Which bank a file is from, by the names it carries: the file name and any
 * lines above the table. The names come from the bank list (institutions
 * table), so a bank added there is recognised with no code change.
 */
import type { CatalogEntry } from '@/features/connections/catalog';

/** Words only: "TD_visa-June2026.csv" → " td visa june 2026 csv ". */
function words(text: string): string {
  const w = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/(\d)([a-z])|([a-z])(\d)/g, '$1$3 $2$4')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return ` ${w} `;
}

/**
 * The one bank these texts name, or null when none or more than one is named.
 * Brokers are left out: their files are not bank or card statements, and
 * their search words ("TFSA") say what an account is, not whose it is.
 */
export function bankNamedIn(texts: readonly string[], banks: readonly CatalogEntry[]): CatalogEntry | null {
  const haystack = texts.map(words);
  const hits: Array<{ entry: CatalogEntry; name: string }> = [];
  for (const entry of banks) {
    if (entry.group === 'brokers') continue;
    const names = [entry.name, entry.id, ...(entry.aliases ?? [])]
      .map(words)
      .filter((n) => n.trim().length >= 2 && haystack.some((h) => h.includes(n)))
      .sort((a, b) => b.length - a.length);
    if (names[0]) hits.push({ entry, name: names[0] });
  }
  // "State Bank" inside another bank's longer name is not a second bank.
  const own = hits.filter((h) => !hits.some((o) => o !== h && o.name.length > h.name.length && o.name.includes(h.name)));
  return own.length === 1 ? own[0]!.entry : null;
}
