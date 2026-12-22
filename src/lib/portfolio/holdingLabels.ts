/**
 * What a holding is called and where it sits, in the words shown to the user.
 * Overview and Holdings both use these, so a holding has one headline and one
 * account label everywhere.
 *
 * Nothing here knows a specific fund, security or institution: the rules read
 * the shape of the text the API sends.
 */
import { describeAccountType, formatBrokerLabel, humanizeLabel } from '@/utils/labels';

export interface HoldingNameFields {
  symbol?: string | null;
  displaySymbol?: string | null;
  symbolIsSynthetic?: boolean | null;
  name?: string | null;
  companyName?: string | null;
}

/** `<SCHEME>:<code>`: an internal code the backend makes for funds, bonds and cash. No ticker has a colon. */
const PREFIXED_CODE = /^[A-Za-z0-9]+:.+$/;
/** A bare ISIN: 2 letters, 9 letters or digits, 1 check digit. */
const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
const HEADLINE_MAX = 28;

/** Is this symbol an internal code rather than a ticker? (The API says so when it can.) */
export function isSyntheticSymbol(holding: HoldingNameFields): boolean {
  if (typeof holding.symbolIsSynthetic === 'boolean') return holding.symbolIsSynthetic;
  const symbol = String(holding.symbol ?? '').trim();
  return PREFIXED_CODE.test(symbol) || ISIN.test(symbol);
}

/** The first " - " part of a name, cut at a word to `max` characters. */
function shortName(name: string, max = HEADLINE_MAX): string {
  const head = (name.split(' - ')[0] ?? name).trim() || name.trim();
  if (head.length <= max) return head;
  const cut = head.slice(0, max + 1);
  const atWord = cut.lastIndexOf(' ');
  return `${(atWord > max / 2 ? cut.slice(0, atWord) : head.slice(0, max)).trimEnd()}…`;
}

/** The company or scheme name, when the API sent one. */
export function holdingName(holding: HoldingNameFields): string | null {
  return holding.name?.trim() || holding.companyName?.trim() || null;
}

/**
 * The headline of a holding: the API's `displaySymbol`; on older responses the
 * ticker, or for an internal code the name (shortened), or the code without
 * its prefix. Never empty unless the holding has no symbol at all.
 */
export function holdingTitle(holding: HoldingNameFields): string {
  const given = holding.displaySymbol?.trim();
  if (given) return given;
  const symbol = String(holding.symbol ?? '').trim();
  if (!isSyntheticSymbol(holding)) return symbol;
  const name = holdingName(holding);
  if (name) return shortName(name);
  return symbol.includes(':') ? symbol.slice(symbol.indexOf(':') + 1).trim() || symbol : symbol;
}

/** Headline plus the second line (the full name, when it says more than the headline). */
export function holdingHeadline(holding: HoldingNameFields): { title: string; subtitle: string | null } {
  const title = holdingTitle(holding);
  const name = holdingName(holding);
  const same = !name || name.toLowerCase() === title.toLowerCase() || name === String(holding.symbol ?? '').trim();
  return { title, subtitle: same ? null : name };
}

export interface HoldingPlaceFields {
  institutionName?: string | null;
  broker?: string | null;
  accountType?: string | null;
}

/**
 * Where a holding sits: the institution, else the broker it came through, else
 * what kind of account it is. "Added by hand" is only said of a holding the
 * user typed in: account type `manual`, or (older servers, which send no
 * account type) the broker key `manual`. A holding with nothing on record is
 * under "Other accounts".
 */
export function holdingPlace(holding: HoldingPlaceFields): string {
  const institution = holding.institutionName?.trim();
  if (institution) return humanizeLabel(institution);
  const brokerKey = String(holding.broker ?? '').trim().toLowerCase();
  if (brokerKey && brokerKey !== 'manual') return formatBrokerLabel(holding.broker);
  if (holding.accountType === undefined && brokerKey === 'manual') return describeAccountType('manual').label;
  return describeAccountType(holding.accountType).label;
}
