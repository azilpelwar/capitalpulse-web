/**
 * What the user can connect, and the best way to connect each one. The user
 * picks a name; the app picks the method, so nobody has to know what Plaid,
 * Kite or a statement import is.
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
import type { GmailBankId } from '@/features/gmail/contract';
import type { BankProfileId } from '@/features/gmail/bankProfiles';

export type ConnectMethod = 'plaid-investments' | 'plaid-spending' | 'alerts' | 'kite';
export type CatalogGroup = 'ca-banks' | 'in-banks' | 'brokers';

export interface CatalogEntry {
  id: string;
  name: string;
  group: CatalogGroup;
  method: ConnectMethod;
  /** Extra words that should find it in search. */
  aliases?: string[];
  /** Gmail alert sender to preselect. */
  gmailBank?: GmailBankId;
  /** Known CSV export reader. */
  statementProfile?: BankProfileId;
  /** Investments: what to offer when Plaid fails. */
  fallback?: 'questrade';
  /** One line under the name in the plan. */
  hint?: string;
}

export const GROUP_LABEL: Record<CatalogGroup, string> = {
  'ca-banks': 'Canadian banks & cards',
  'in-banks': 'Indian banks',
  brokers: 'Brokers & investment accounts',
};

export const CATALOG: CatalogEntry[] = [
  // Canadian banks and cards
  {
    id: 'rbc',
    name: 'RBC Royal Bank',
    group: 'ca-banks',
    method: 'plaid-spending',
    aliases: ['royal bank', 'rbc visa', 'avion'],
    gmailBank: 'rbc',
    statementProfile: 'rbc',
  },
  { id: 'mbna', name: 'MBNA', group: 'ca-banks', method: 'plaid-spending', statementProfile: 'mbna', aliases: ['mbna mastercard'] },
  {
    id: 'pcf',
    name: 'PC Financial',
    group: 'ca-banks',
    method: 'plaid-spending',
    statementProfile: 'pcf',
    aliases: ['pc mastercard', 'president', 'loblaw', 'pc optimum'],
  },
  { id: 'td', name: 'TD Canada Trust', group: 'ca-banks', method: 'plaid-spending', aliases: ['td bank', 'toronto dominion'] },
  { id: 'scotia', name: 'Scotiabank', group: 'ca-banks', method: 'plaid-spending', aliases: ['bank of nova scotia'] },
  { id: 'bmo', name: 'BMO', group: 'ca-banks', method: 'plaid-spending', aliases: ['bank of montreal'] },
  { id: 'cibc', name: 'CIBC', group: 'ca-banks', method: 'plaid-spending' },
  { id: 'tangerine', name: 'Tangerine', group: 'ca-banks', method: 'plaid-spending' },
  { id: 'simplii', name: 'Simplii Financial', group: 'ca-banks', method: 'plaid-spending' },
  { id: 'amex-ca', name: 'American Express', group: 'ca-banks', method: 'plaid-spending', aliases: ['amex'] },
  { id: 'ctfs', name: 'Canadian Tire Triangle', group: 'ca-banks', method: 'plaid-spending', aliases: ['triangle', 'canadian tire'] },
  { id: 'eq', name: 'EQ Bank', group: 'ca-banks', method: 'plaid-spending' },
  { id: 'desjardins', name: 'Desjardins', group: 'ca-banks', method: 'plaid-spending' },
  { id: 'ws-cash', name: 'Wealthsimple Cash / chequing', group: 'ca-banks', method: 'plaid-spending', aliases: ['wealthsimple chequing'] },

  // Indian banks
  { id: 'sbi', name: 'State Bank of India (SBI)', group: 'in-banks', method: 'alerts', gmailBank: 'sbi', aliases: ['sbi', 'state bank'] },
  { id: 'hdfc', name: 'HDFC Bank', group: 'in-banks', method: 'alerts', gmailBank: 'hdfc' },
  { id: 'icici', name: 'ICICI Bank', group: 'in-banks', method: 'alerts', gmailBank: 'icici' },
  { id: 'axis', name: 'Axis Bank', group: 'in-banks', method: 'alerts', gmailBank: 'axis' },
  { id: 'kotak', name: 'Kotak Mahindra Bank', group: 'in-banks', method: 'alerts', aliases: ['kotak'] },

  // Brokers and investment accounts
  { id: 'wealthsimple', name: 'Wealthsimple', group: 'brokers', method: 'plaid-investments', aliases: ['ws', 'tfsa', 'rrsp', 'fhsa'] },
  {
    id: 'questrade',
    name: 'Questrade',
    group: 'brokers',
    method: 'plaid-investments',
    fallback: 'questrade',
  },
  { id: 'zerodha', name: 'Zerodha', group: 'brokers', method: 'kite', aliases: ['kite', 'india stocks'], hint: "You'll sign in on Zerodha's Kite page." },
  { id: 'rbc-di', name: 'RBC Direct Investing', group: 'brokers', method: 'plaid-investments' },
  { id: 'td-di', name: 'TD Direct Investing', group: 'brokers', method: 'plaid-investments', aliases: ['td webbroker', 'webbroker'] },
  { id: 'ibkr', name: 'Interactive Brokers', group: 'brokers', method: 'plaid-investments', aliases: ['ibkr'] },
  { id: 'nbdb', name: 'National Bank Direct Brokerage', group: 'brokers', method: 'plaid-investments', aliases: ['nbdb'] },
  { id: 'scotia-itrade', name: 'Scotia iTRADE', group: 'brokers', method: 'plaid-investments', aliases: ['itrade'] },
  { id: 'cibc-io', name: 'CIBC Investor’s Edge', group: 'brokers', method: 'plaid-investments', aliases: ['investors edge'] },
  { id: 'bmo-io', name: 'BMO InvestorLine', group: 'brokers', method: 'plaid-investments', aliases: ['investorline'] },
  { id: 'us-broker', name: 'Fidelity, Schwab, Robinhood and other US brokers', group: 'brokers', method: 'plaid-investments', aliases: ['fidelity', 'schwab', 'robinhood', 'vanguard', 'etrade', 'e*trade'] },
];

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Entries matching a search; all of them for an empty query. */
export function searchCatalog(query: string, entries: CatalogEntry[] = CATALOG): CatalogEntry[] {
  const q = fold(query);
  if (!q) return entries;
  return entries.filter((e) => [e.name, ...(e.aliases ?? [])].some((n) => fold(n).includes(q)));
}

export function catalogEntry(id: string | null | undefined): CatalogEntry | null {
  return CATALOG.find((e) => e.id === id) ?? null;
}
