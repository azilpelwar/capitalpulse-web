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

/**
 * Generic codes shown uppercase that the rules below cannot derive, because
 * they contain a vowel: major exchanges and the currencies the app supports.
 * (Anything without a vowel, e.g. a depository or exchange code such as
 * "cdsl" or "tsx", is uppercased by rule and needs no entry.)
 */
const CODES = new Set(['nse', 'bse', 'nyse', 'nasdaq', 'lse', 'usd', 'cad', 'inr', 'eur', 'gbp', 'isa', 'reit', 'adr', 'ipo']);

/** Short forms without a vowel that are abbreviations, not acronyms: title case. */
const ABBREVIATIONS = new Set(['ltd', 'pvt', 'mr', 'mrs', 'ms', 'dr', 'st', 'jr', 'sr', 'vs', 'pty', 'plc', 'llc', 'llp']);

/** Small words kept lowercase inside a label ("Added by hand"). */
const MINOR_WORDS = new Set(['a', 'an', 'and', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);

const HAS_LOWER = /[a-z]/;
const HAS_UPPER = /[A-Z]/;
const LETTERS_ONLY = /^[a-z]+$/;
const VOWEL = /[aeiouy]/;

/** Is this lowercase word an acronym? By the documented sets, then by shape. */
function isAcronym(word: string, single: boolean): boolean {
  if (ACRONYMS.has(word)) return single || !STANDALONE_ONLY.has(word);
  if (CODES.has(word)) return true;
  if (ABBREVIATIONS.has(word)) return false;
  // 2 to 5 letters and no vowel: nobody writes such a word, it is a code ("cdsl", "nsdl", "tsx").
  return LETTERS_ONLY.test(word) && word.length >= 2 && word.length <= 5 && !VOWEL.test(word);
}

function humanizeLowerWord(word: string, single: boolean, first: boolean): string {
  const special = SPECIAL_LABELS[word];
  if (special) return special;
  if (isAcronym(word, single)) return word.toUpperCase();
  // Plural of an acronym: "etfs" -> "ETFs".
  if (word.length > 3 && word.endsWith('s') && isAcronym(word.slice(0, -1), false)) {
    return `${word.slice(0, -1).toUpperCase()}s`;
  }
  if (!first && MINOR_WORDS.has(word)) return word;
  return titleCaseWord(word);
}

/**
 * Display label for ANY machine key or lower-case name the API sends:
 * "mutual_fund" -> "Mutual Fund", "cdsl" -> "CDSL", "etf" -> "ETF",
 * "spousal-rrsp" -> "Spousal RRSP", "mutual Funds" -> "Mutual Funds".
 *
 * Rules, in order, per word (words are split on `_`, `-`, spaces and camelCase):
 *  1. A word the source wrote with capitals is kept as written ("iShares",
 *     "NSDL", "McKay"), unless the whole value is an upper snake/kebab key
 *     ("MUTUAL_FUND"), which is treated like its lowercase form.
 *  2. A lowercase word that is an acronym is uppercased: the documented sets
 *     above (account types, a few generic finance codes), or any 2 to 5 letter
 *     word without a vowel.
 *  3. Small joining words stay lowercase after the first word.
 *  4. Everything else gets a capital first letter.
 *
 * Use it wherever a grouping label, filter chip or type name is shown, so no
 * raw key reaches the screen. It never changes the key itself.
 */
export function humanizeLabel(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
  if (!raw) return '';
  const wholeSpecial = SPECIAL_LABELS[raw.toLowerCase()];
  if (wholeSpecial) return wholeSpecial;

  // An upper snake/kebab key carries no casing information.
  const shoutedKey = !HAS_LOWER.test(raw) && /[_-]/.test(raw) && !/\s/.test(raw);
  const source = shoutedKey ? raw.toLowerCase() : raw;
  // camelCase is split only in a single machine token ("fixedIncome"), never in a written name ("iShares").
  const spaced = /\s/.test(source) ? source : source.replace(/([a-z0-9]{2})([A-Z][a-z])/g, '$1 $2');
  const words = spaced
    .split(/[\s_-]+/)
    .filter(Boolean);
  const single = words.length === 1;
  return words
    .map((word, index) => {
      if (HAS_UPPER.test(word)) {
        // "Fhsa" / "Cad": a capitalised acronym is still an acronym.
        const lower = word.toLowerCase();
        if (word === titleCaseWord(word) && isAcronym(lower, single)) return lower.toUpperCase();
        return word;
      }
      return humanizeLowerWord(word, single, index === 0);
    })
    .join(' ');
}

export type AllocationLabelKind = 'currency' | 'broker' | 'type';

export function formatAllocationLabel(value: unknown, kind?: AllocationLabelKind): string {
  const raw = typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
  if (!raw) return raw;
  if (kind === 'currency' && CURRENCY_CODE.test(raw)) {
    return raw.toUpperCase();
  }
  return humanizeLabel(raw);
}

/** Account type keys that mean "we do not know the account type". */
const UNKNOWN_ACCOUNT_TYPES = new Set(['', 'unknown', 'null', 'none', 'undefined', 'other', 'others', 'n/a', 'na', 'unclassified']);

/** Stable key of the "no account type on record" bucket. */
export const OTHER_ACCOUNTS_KEY = 'other';

export interface AccountTypeLabel {
  /** Stable key: the type as a lower snake case key, or `other` when it is not known. */
  key: string;
  label: string;
  /** One sentence for the user when the label needs explaining. */
  note?: string;
}

/**
 * Account type as shown to the user. A missing type is "Other accounts" (the
 * account's type is simply not on record: statement imports, some direct
 * broker links), `manual` is a holding typed in by hand, and every other key
 * goes through `humanizeLabel`.
 */
export function describeAccountType(value: unknown): AccountTypeLabel {
  const raw = typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
  const key = raw.toLowerCase().replace(/[\s-]+/g, '_');
  if (UNKNOWN_ACCOUNT_TYPES.has(key)) {
    return {
      key: OTHER_ACCOUNTS_KEY,
      label: 'Other accounts',
      note: 'Other accounts are holdings whose account type is not on record, such as statement imports and some broker connections.',
    };
  }
  if (key === 'manual') {
    return { key, label: 'Added by hand', note: 'Added by hand are holdings you typed in yourself.' };
  }
  return { key, label: humanizeLabel(raw) };
}

/** Currency code for display: trimmed and uppercase ("usd" -> "USD"). */
export function formatCurrencyCode(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : value == null ? '' : String(value);
}

export function formatAccountTypeLabel(value: unknown): string {
  return describeAccountType(value).label;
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
