/** Invented data: payees left out, matched transactions, and statement imports. */
import { isoDaysAgo } from '@/dev/fixtures/dates';
import type { FixtureRequest } from '@/dev/fixtureFetch';
import type { LeftOutPayee, MatchSide, SpendingMatches } from '@/features/spending/contract';
import type { SpendingAccount } from '@/features/gmail/contract';
import type { AccountCoverage, AccountKind, ImportSummary, StatementImport } from '@/features/statements/contract';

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

/** GET /spending/account-kinds */
export const accountKindsFixture: { kinds: AccountKind[] } = {
  kinds: [
    { kind: 'checking', label: 'Chequing', treatment: 'bank' },
    { kind: 'savings', label: 'Savings', treatment: 'bank' },
    { kind: 'credit_card', label: 'Credit card', treatment: 'card' },
    { kind: 'line_of_credit', label: 'Line of credit', treatment: 'credit_line' },
    { kind: 'mortgage', label: 'Mortgage', treatment: 'loan' },
    { kind: 'loan', label: 'Loan', treatment: 'loan' },
    { kind: 'investment', label: 'Investment', treatment: 'investment' },
  ],
};

const IMPORTS: ImportSummary[] = [
  { id: '00000000-0000-4000-8000-000000000002', status: 'draft', createdAt: `${isoDaysAgo(1)}T15:00:00Z`, appliedAt: null, files: ['northgate-july.csv'], added: 0, known: 0, accounts: 1, questions: 1 },
  {
    id: '00000000-0000-4000-8000-000000000001',
    status: 'applied',
    createdAt: `${isoDaysAgo(6)}T15:00:00Z`,
    appliedAt: `${isoDaysAgo(6)}T15:04:00Z`,
    files: ['juniper-jan.pdf', 'juniper-feb.pdf', 'juniper-apr.pdf', 'northgate-h1.csv'],
    added: 412,
    known: 37,
    accounts: 2,
    questions: 0,
  },
];

const COVERAGE: AccountCoverage[] = [
  {
    accountId: 'acc-1',
    from: '2026-01-20',
    to: '2026-05-19',
    periods: [
      { from: '2026-01-20', to: '2026-02-19', printed: true },
      { from: '2026-02-20', to: '2026-03-19', printed: true },
      { from: '2026-04-20', to: '2026-05-19', printed: true },
    ],
    gaps: [{ from: '2026-03-20', to: '2026-04-19' }],
    files: 3,
  },
  { accountId: 'acc-2', from: '2026-01-02', to: '2026-06-30', periods: [{ from: '2026-01-02', to: '2026-06-30' }], gaps: [], files: 1 },
];

/** GET /spending/imports */
export const statementImportsFixture = { imports: IMPORTS, coverage: COVERAGE };

/** GET /spending/imports/:id — an import with one question open, as the review step shows it. */
export const statementImportFixture: StatementImport = {
  id: '00000000-0000-4000-8000-000000000002',
  status: 'ready',
  createdAt: `${isoDaysAgo(1)}T15:00:00Z`,
  appliedAt: null,
  undoneAt: null,
  errorCode: null,
  files: [
    { id: 'file-1', fileName: 'northgate-july.csv', format: 'csv', status: 'read', errorCode: null, accounts: 2, rows: 64 },
    { id: 'file-2', fileName: 'payslip.pdf', format: 'pdf', status: 'error', errorCode: 'NOT_STATEMENT', accounts: 0, rows: 0 },
  ],
  accounts: [
    {
      key: 'n:2201:CAD', partIds: ['part-1'], files: 1, bankName: 'Northgate Bank', last4: '2201', currency: 'CAD', kind: 'checking', kindSource: 'remembered',
      kindSuggestion: null, treatment: 'bank', rows: 52, from: '2026-07-01', to: '2026-07-31', gaps: [], balance: { match: 0, mismatch: 0, unknown: 0 },
      targetAccountId: 'acc-2', skipped: false, needs: [], outcome: 'import',
    },
    {
      key: 'n:7730:CAD', partIds: ['part-2'], files: 1, bankName: 'Northgate Bank', last4: '7730', currency: 'CAD', kind: null, kindSource: null,
      kindSuggestion: 'line_of_credit', treatment: null, rows: 12, from: '2026-07-02', to: '2026-07-28', gaps: [], balance: { match: 0, mismatch: 0, unknown: 0 },
      targetAccountId: null, skipped: false, needs: ['kind'], outcome: 'held',
    },
  ],
  reading: 0,
  questions: 1,
  preview: {
    accounts: [
      {
        key: 'n:2201:CAD', accountId: 'acc-2', created: false, rows: 52, added: 49, known: 3,
        spending: { count: 38, amount: 2140.55 }, refunds: { count: 1, amount: 24.1 }, income: { count: 2, amount: 5200 },
        movedOut: { count: 6, amount: 1900 }, movedIn: { count: 2, amount: 400 }, paired: 5,
      },
    ],
    added: 49,
    known: 3,
    from: '2026-07-01',
    to: '2026-07-31',
  },
  result: null,
};
