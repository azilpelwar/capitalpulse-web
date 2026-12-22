/** Invented card spending for the DEV preview. Merchants, banks and cards are made up. */
import type {
  SpendingCategory,
  SpendingSummary,
  SpendingTransaction,
  WidgetTokenListResponse,
} from '@/features/spending/contract';
import type { FixtureRequest } from '@/dev/fixtureFetch';
import { daysAgo, isoDate, isoDaysAgo, isoTimeAgo, noise } from '@/dev/fixtures/dates';

// As the backend labels a card: the institution and the last four digits.
const CARD_A = 'Northgate Bank ••4410';
const CARD_B = 'Juniper Card Services ••8821';

const MERCHANTS: [merchant: string, category: SpendingCategory, amount: number, card: string][] = [
  ['Greenfield Market', 'groceries', 86.42, CARD_A],
  ['Copper Kettle Cafe', 'dining', 14.75, CARD_B],
  ['Metro Transit Pass', 'transport', 42.0, CARD_A],
  ['Lumen Streaming', 'subscriptions', 16.99, CARD_B],
  ['Harbourfront Bistro', 'dining', 68.3, CARD_A],
  ['Pinecone Outfitters', 'shopping', 129.0, CARD_B],
  ['Riverside Pharmacy', 'health', 23.18, CARD_A],
  ['Northern Hydro', 'bills', 94.6, CARD_A],
  ['Greenfield Market', 'groceries', 54.07, CARD_A],
  ['Skyline Air', 'travel', 312.4, CARD_B],
  ['Pinecone Outfitters', 'shopping', -40.0, CARD_B],
  ['Starlight Cinema', 'entertainment', 28.5, CARD_B],
  ['Cedar Home Supply', 'home', 77.25, CARD_A],
  ['Bluebird Fuel', 'transport', 61.8, CARD_A],
];

const recent: SpendingTransaction[] = MERCHANTS.map(([merchant, category, amount, cardLabel], index) => ({
  id: `txn-${index + 1}`,
  date: isoDaysAgo(Math.floor(index / 2)),
  merchant,
  amount,
  category,
  cardLabel,
  pending: index === 0,
  source: index % 5 === 4 ? 'statement' : 'plaid',
}));

const BY_CATEGORY: [SpendingCategory, number, number][] = [
  ['groceries', 742.18, 14],
  ['dining', 486.4, 17],
  ['travel', 312.4, 1],
  ['shopping', 288.6, 5],
  ['transport', 246.9, 9],
  ['bills', 214.35, 3],
  ['subscriptions', 86.95, 5],
  ['entertainment', 74.5, 3],
  ['home', 77.25, 1],
  ['health', 61.3, 3],
  ['other', 38.2, 4],
];

const monthTotal = Math.round(BY_CATEGORY.reduce((total, [, amount]) => total + amount, 0) * 100) / 100;

function monthLabel(date: Date): string {
  return date.toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function spendingSummary(): SpendingSummary {
  const daily = Array.from({ length: 30 }, (_, index) => {
    const age = 29 - index;
    const weekend = [0, 6].includes(daysAgo(age).getUTCDay());
    const base = noise(age, 7) < 0.18 ? 0 : 35 + noise(age, 11) * (weekend ? 190 : 95);
    return { date: isoDaysAgo(age), total: Math.round(base * 100) / 100 };
  });
  const weekTotal = daily.slice(-7).reduce((total, day) => total + day.total, 0);
  return {
    currency: 'CAD',
    generatedAt: new Date().toISOString(),
    timezone: 'America/Toronto',
    lastTransactionAt: isoTimeAgo(3),
    sources: [
      { source: 'plaid', institution: 'Northgate Bank', lastSyncAt: isoTimeAgo(3), status: 'ok' },
      { source: 'plaid', institution: 'Juniper Card Services', lastSyncAt: isoTimeAgo(4), status: 'ok' },
    ],
    today: { total: daily[daily.length - 1]?.total ?? 0, count: 2 },
    week: { total: Math.round(weekTotal * 100) / 100, count: 19 },
    month: {
      total: monthTotal,
      count: BY_CATEGORY.reduce((total, [, , count]) => total + count, 0),
      label: monthLabel(new Date()),
      previousMonthToDateTotal: Math.round(monthTotal * 0.88 * 100) / 100,
    },
    byCategory: BY_CATEGORY.map(([category, total, count]) => ({ category, total, count })),
    byCard: [
      { cardId: 'card-a', label: 'Northgate Cashback Visa', institution: 'Northgate Bank', last4: '4410', total: 1688.2, count: 41 },
      { cardId: 'card-b', label: 'Juniper Rewards Mastercard', institution: 'Juniper Card Services', last4: '8821', total: Math.round((monthTotal - 1688.2) * 100) / 100, count: 24 },
    ],
    daily,
    recent,
    otherCurrencies: [{ currency: 'USD', monthTotal: 64.2 }],
    moneyIn: {
      month: { total: 6900, count: 3 },
      recent: [
        { id: 'in-1', date: isoDaysAgo(6), description: 'Payroll deposit, Brightwater Studio', amount: 3300, currency: 'CAD', accountLabel: 'Everyday Chequing ••0042', source: 'plaid' },
        { id: 'in-2', date: isoDaysAgo(20), description: 'Payroll deposit, Brightwater Studio', amount: 3300, currency: 'CAD', accountLabel: 'Everyday Chequing ••0042', source: 'plaid' },
        { id: 'in-3', date: isoDaysAgo(11), description: 'e-Transfer from Sam Rivera', amount: 300, currency: 'CAD', accountLabel: 'Everyday Chequing ••0042', source: 'plaid' },
      ],
      otherCurrencies: [],
    },
  };
}

function emptySummary(): SpendingSummary {
  return {
    ...spendingSummary(),
    sources: [],
    lastTransactionAt: null,
    today: { total: 0, count: 0 },
    week: { total: 0, count: 0 },
    month: { total: 0, count: 0, label: monthLabel(new Date()), previousMonthToDateTotal: null },
    byCategory: [],
    byCard: [],
    daily: [],
    recent: [],
    otherCurrencies: [],
    moneyIn: undefined,
  };
}

/** GET /spending/summary */
export function spendingSummaryFixture({ scenario }: FixtureRequest): SpendingSummary {
  return scenario === 'empty' ? emptySummary() : spendingSummary();
}

/** GET /spending/widget-tokens */
export function widgetTokensFixture({ scenario }: FixtureRequest): WidgetTokenListResponse {
  if (scenario === 'empty') return { tokens: [] };
  return {
    tokens: [
      { id: 'wt-1', label: 'Kitchen tablet', createdAt: isoDate(daysAgo(40)), lastUsedAt: isoTimeAgo(1) },
      { id: 'wt-2', label: "Alex's phone widget", createdAt: isoDate(daysAgo(12)), lastUsedAt: isoTimeAgo(9) },
    ],
  };
}
