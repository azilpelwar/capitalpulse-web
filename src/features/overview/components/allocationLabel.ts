/**
 * Display names for allocation slices (currency, broker, account type).
 * Data keys stay unchanged; this only affects what the user sees.
 */

/** Labels whose casing can't be derived from a rule. */
const SPECIAL_LABELS: Record<string, string> = {
  kite: 'Kite',
  '401k': '401(k)',
  '403b': '403(b)',
};

/**
 * Words always shown uppercase: registered account types (CA, US, IN),
 * common broker abbreviations, and other financial acronyms.
 */
const ACRONYMS = new Set([
  // Canada
  'fhsa', 'tfsa', 'rrsp', 'resp', 'rdsp', 'rrif', 'lif', 'lira', 'lrsp',
  'lrif', 'prif', 'rlif', 'rlsp', 'dpsp', 'gic', 'hisa',
  // US
  'ira', 'hsa', 'sep', 'simple', 'utma', 'ugma',
  // India
  'ppf', 'nps', 'epf', 'demat', 'nre', 'nro', 'fd', 'rd', 'sip',
  // Brokers / misc
  'ibkr', 'rbc', 'td', 'bmo', 'cibc', 'hsbc', 'etf', 'usa', 'us',
]);

/** Words that are an acronym only when they stand alone (e.g. "Simple" in prose). */
const STANDALONE_ONLY = new Set(['simple', 'demat']);

/** ISO 4217 codes are shown uppercase on the currency panel. */
const CURRENCY_CODE = /^[a-z]{3}$/i;

function titleCaseWord(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

export type AllocationLabelKind = 'currency' | 'broker' | 'type';

export function formatAllocationLabel(value: unknown, kind?: AllocationLabelKind): string {
  const raw = typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
  if (!raw) return raw;

  const lower = raw.toLowerCase();
  if (kind === 'currency' && CURRENCY_CODE.test(raw)) {
    return raw.toUpperCase();
  }
  const special = SPECIAL_LABELS[lower];
  if (special) return special;

  const words = lower.split(/[\s_]+/).filter(Boolean);
  const single = words.length === 1;
  return words
    .map((word) => {
      if (ACRONYMS.has(word) && (single || !STANDALONE_ONLY.has(word))) {
        return word.toUpperCase();
      }
      return SPECIAL_LABELS[word] ?? titleCaseWord(word);
    })
    .join(' ');
}
