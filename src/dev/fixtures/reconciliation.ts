/** Invented data: payees left out, matched transactions, and statement imports. */
import { isoDaysAgo } from '@/dev/fixtures/dates';
import type { FixtureRequest } from '@/dev/fixtureFetch';
import type { LeftOutPayee, MatchSide, SpendingMatches } from '@/features/spending/contract';
import type { SpendingAccount, StatementImportResult } from '@/features/gmail/contract';

/** `?scenario=legacy`: a backend without these endpoints. */
const missing = () => new Response(JSON.stringify({ message: 'Not found' }), { status: 404 });

const CHEQUING = 'Northgate Bank ••2201';
const CARD = 'Juniper Card Services ••4410';

const side = (id: string, days: number, description: string, account: string): MatchSide => ({
  id,
  date: isoDaysAgo(days),
  description,
  account,
  source: 'statement',
});

/** GET /spending/categories */
export function spendingCategoriesFixture({ scenario }: FixtureRequest): { leftOut: LeftOutPayee[]; countPeople: boolean } | Response {
  if (scenario === 'legacy') return missing();
  return {
    countPeople: true,
    leftOut: [
      { payee: 'Wire from Harbour Overseas Bank reference to own account', direction: 'credit', countAs: 'income', currency: 'CAD', count: 2, total: 4100, lastDate: isoDaysAgo(20) },
      { payee: 'E-transfer Sample Broker', direction: 'debit', countAs: 'spending', currency: 'CAD', count: 3, total: 1500, lastDate: isoDaysAgo(9) },
      { payee: 'Payment thank you', direction: 'credit', countAs: 'refund', currency: 'CAD', count: 1, total: 320.4, lastDate: isoDaysAgo(12) },
    ],
  };
}

/** GET /spending/matches */
export function spendingMatchesFixture({ scenario }: FixtureRequest): SpendingMatches | Response {
  if (scenario === 'legacy') return missing();
  return {
    suggested: [
      { type: 'card_payment', amount: 100, currency: 'CAD', a: side('s1', 6, 'BILL PAYMENT 0042 EXAMPLE SERVICES', CHEQUING), b: side('s2', 4, 'PAYMENT RECEIVED', CARD) },
      { type: 'transfer', amount: 500, currency: 'CAD', a: side('s3', 11, 'TRASPASO A AHORRO', CHEQUING), b: side('s4', 11, 'DEPOSIT', 'Tidewater Credit Union ••7003') },
    ],
    matched: [
      { type: 'card_payment', amount: 812.37, currency: 'CAD', a: side('m1', 15, 'MISC PAYMENT JUNIPER', CHEQUING), b: side('m2', 13, 'PAYMENT THANK YOU', CARD) },
      { type: 'duplicate', amount: 3.3, currency: 'CAD', a: side('m3', 18, 'SAMPLE TRANSIT FARE', CARD), b: side('m4', 19, 'SAMPLE TRANSIT', CARD) },
      { type: 'dropped', amount: 150, currency: 'CAD', a: side('m5', 22, 'Example Fuel hold', CARD), b: null },
    ],
  };
}

const ACCOUNTS: SpendingAccount[] = [
  {
    id: 'acc-1',
    institution: 'Juniper Card Services',
    name: 'Juniper Card Services',
    accountType: 'credit_card',
    last4: '4410',
    currency: 'CAD',
    source: 'statement',
    statement: { from: '2026-01-04', to: '2026-06-28', refunds: { count: 2, amount: 64.2 }, paired: 5, unpaired: { count: 0, amount: 0 }, emptyMonths: ['2026-04'] },
  },
  {
    id: 'acc-2',
    institution: 'Northgate Bank',
    name: null,
    accountType: 'checking',
    last4: '2201',
    currency: 'CAD',
    source: 'statement',
    statement: { from: '2026-01-02', to: '2026-06-30', refunds: { count: 0, amount: 0 }, paired: 9, unpaired: { count: 3, amount: 1500 }, emptyMonths: [] },
  },
];

/** GET /spending/accounts */
export const spendingAccountsFixture = { accounts: ACCOUNTS };

/** POST /spending/statements/import */
export const statementImportFixture: StatementImportResult = { imported: 3, skipped: 1, duplicatesFlagged: 0, accountId: 'acc-1' };
