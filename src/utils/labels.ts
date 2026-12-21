/**
 * Display casing for currency codes, broker names and account types.
 * Data keys stay unchanged; this only affects what the user sees.
 * Use these everywhere such labels are shown so every screen agrees.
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
  'ppf', 'nps', 'epf', 'demat', 'nre', 'nro', 'fd', 'rd', 'sip', 'cas',
  // Brokers / misc
  'ibkr', 'rbc', 'td', 'bmo', 'cibc', 'hsbc', 'etf', 'usa', 'us',
]);

/** Words that are an acronym only when they are the whole label (e.g. "simple" in prose). */
const STANDALONE_ONLY = new Set(['simple', 'demat', 'us', 'sep', 'fd', 'rd']);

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

/** Currency code for display: trimmed and uppercase ("usd" -> "USD"). */
export function formatCurrencyCode(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : value == null ? '' : String(value);
}

export function formatAccountTypeLabel(value: unknown): string {
  return formatAllocationLabel(value, 'type');
}

export function formatBrokerLabel(value: unknown): string {
  return formatAllocationLabel(value, 'broker');
}

/**
 * For free text we don't own (AI chart labels, provider strings): only fix
 * known acronyms, keep every other word exactly as written.
 */
export function fixAcronymCasing(text: string): string {
  const whole = text.trim().toLowerCase();
  if (SPECIAL_LABELS[whole]) return SPECIAL_LABELS[whole];
  if (ACRONYMS.has(whole)) return whole.toUpperCase();
  return text.replace(/[A-Za-z0-9]+/g, (word) => {
    const lower = word.toLowerCase();
    return ACRONYMS.has(lower) && !STANDALONE_ONLY.has(lower) ? lower.toUpperCase() : word;
  });
}
