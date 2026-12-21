/**
 * What the user can connect, and the best way to connect each one. The user
 * picks a name; the app picks the method, so nobody has to know what Plaid,
 * Kite or a statement import is.
 *
 * The list comes from the API (`GET /connections/catalog`, backend
 * `institutions` table, docs/INSTITUTIONS.md): adding a bank is a database
 * row, not a web deploy. This file only holds the types, labels and search.
 *
 * Methods:
 * Plaid first (Ankur, Dec 21): every institution Plaid lists starts with
 * Plaid. Other options appear only after Plaid fails or is closed:
 * - plaid-investments: Plaid investments link → Holdings. Fallback: `fallback`
 *                      ('questrade' = Questrade's own API), else add by hand.
 * - plaid-spending:    Plaid transactions link (cards, chequing, savings) → Spending.
 *                      Fallback: past statements + Gmail alerts + iPhone taps.
 * - alerts:            banks not on Plaid at all (Indian banks): those three steps.
 * - kite:              Zerodha Kite sign-in → Holdings (not on Plaid).
 */
import type { BankProfileId } from '@/features/gmail/bankProfiles';

export type ConnectMethod = 'plaid-investments' | 'plaid-spending' | 'alerts' | 'kite';
export type CatalogGroup = 'ca-banks' | 'in-banks' | 'brokers';

/** One row of GET /connections/catalog. */
export interface ApiInstitution {
  id: string;
  name: string;
  group: string;
  method: string;
  country: string;
  aliases: string[];
  hint: string | null;
  fallback: 'questrade' | null;
  statementProfile: string | null;
  statementSteps: string[];
  statementNote: string | null;
  /** Gmail alert senders are known for this bank. */
  gmail: boolean;
  /** A rule-based parser reads its alerts (else they go to the review list). */
  gmailParser: boolean;
  /** Public https logo (backend migration 014); older backends omit it. */
  logoUrl?: string | null;
}

export interface CatalogEntry {
  id: string;
  name: string;
  group: CatalogGroup;
  method: ConnectMethod;
  /** Extra words that should find it in search. */
  aliases?: string[];
  /** Gmail alert bank to preselect (its id). */
  gmailBank?: string;
  /** Built-in CSV export reader. */
  statementProfile?: BankProfileId;
  /** Where to download a statement, in order. */
  statementSteps?: string[];
  statementNote?: string;
  /** Investments: what to offer when Plaid fails. */
  fallback?: 'questrade';
  /** One line under the name in the plan. */
  hint?: string;
  /** Institution logo; the name's first letter shows without one. */
  logoUrl?: string;
}

export const GROUP_LABEL: Record<CatalogGroup, string> = {
  'ca-banks': 'Canadian banks & cards',
  'in-banks': 'Indian banks',
  brokers: 'Brokers & investment accounts',
};

const GROUPS = new Set<string>(Object.keys(GROUP_LABEL));
const METHODS = new Set<string>(['plaid-investments', 'plaid-spending', 'alerts', 'kite']);
const PROFILES = new Set<string>(['rbc', 'mbna', 'pcf']);

/** API rows → entries. Rows this app version can't show (unknown group or method) are dropped. */
export function toCatalog(rows: ApiInstitution[]): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  for (const r of rows) {
    if (!GROUPS.has(r.group) || !METHODS.has(r.method)) continue;
    out.push({
      id: r.id,
      name: r.name,
      group: r.group as CatalogGroup,
      method: r.method as ConnectMethod,
      aliases: r.aliases.length ? r.aliases : undefined,
      gmailBank: r.gmail ? r.id : undefined,
      statementProfile: r.statementProfile && PROFILES.has(r.statementProfile) ? (r.statementProfile as BankProfileId) : undefined,
      statementSteps: r.statementSteps.length ? r.statementSteps : undefined,
      statementNote: r.statementNote ?? undefined,
      fallback: r.fallback ?? undefined,
      hint: r.hint ?? undefined,
      logoUrl: r.logoUrl ?? undefined,
    });
  }
  return out;
}

/** Banks the statement import offers by name: a built-in reader or download steps. */
export function statementBanks(entries: CatalogEntry[]): CatalogEntry[] {
  return entries.filter((e) => e.statementProfile || e.statementSteps?.length);
}

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Entries matching a search; all of them for an empty query. */
export function searchCatalog(query: string, entries: CatalogEntry[]): CatalogEntry[] {
  const q = fold(query);
  if (!q) return entries;
  return entries.filter((e) => [e.name, ...(e.aliases ?? [])].some((n) => fold(n).includes(q)));
}

export function catalogEntry(id: string | null | undefined, entries: CatalogEntry[]): CatalogEntry | null {
  return entries.find((e) => e.id === id) ?? null;
}
