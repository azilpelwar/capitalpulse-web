/**
 * Invented data for the redesign spending endpoints in the DEV preview:
 * `GET /spending/period`, `GET /spending/review`, `GET /spending/monthly`, `GET /spending/recurring`, `POST /spending/recurring/cancel-plan`.
 * Merchants, banks and cards are made up. One pool of purchases covers the
 * last 14 months, so every date range answers with consistent numbers.
 *
 * `?scenario=empty` answers with no data; `?scenario=legacy` answers 404, as a
 * backend without these endpoints would, to show the page's fallback.
 */
import type {
  CancelPlanResponse,
  DateRange,
  InsightFlag,
  PeriodPreset,
  PeriodTotals,
  PeriodTransaction,
  RecurringResponse,
  RecurringSeries,
  SpendingMonthly,
  SpendingPeriod,
  SpendingReview,
  StatementHole,
} from '@/features/spending/periodContract';
import { json, type FixtureRequest } from '@/dev/fixtureFetch';
import { withoutHiddenSeries } from '@/features/spending/spendingInsights';
import { isoDate, isoDaysAgo, noise } from '@/dev/fixtures/dates';
import { currentInsightPreferences } from '@/dev/fixtures/insights';

// As the backend labels a card: the institution and the last four digits.
const CARD_A = { id: 'card-a', label: 'Northgate Bank ••4410' };
const CARD_B = { id: 'card-b', label: 'Juniper Card Services ••8821' };
const HISTORY_DAYS = 420;
const DAY = 24 * 60 * 60 * 1000;

type Card = typeof CARD_A;
/** [merchant, category, typical amount, card, chance per day] */
const EVERYDAY: [string, string, number, Card, number][] = [
  ['Greenfield Market', 'groceries', 72, CARD_A, 0.3],
  ['Corner Pantry', 'groceries', 24, CARD_B, 0.16],
  ['Copper Kettle Cafe', 'dining', 13, CARD_B, 0.34],
  ['Harbourfront Bistro', 'dining', 64, CARD_A, 0.1],
  ['Metro Transit', 'transport', 3.4, CARD_A, 0.42],
  ['Bluebird Fuel', 'transport', 58, CARD_A, 0.09],
  ['Pinecone Outfitters', 'shopping', 96, CARD_B, 0.07],
  ['Parcel & Post Online', 'shopping', 41, CARD_B, 0.12],
  ['Riverside Pharmacy', 'health', 22, CARD_A, 0.08],
  ['Starlight Cinema', 'entertainment', 29, CARD_B, 0.05],
  ['Cedar Home Supply', 'home', 66, CARD_A, 0.04],
  ['Wagtail Pet Supply', 'c_pet_care', 38, CARD_A, 0.05],
];

const round2 = (n: number) => Math.round(n * 100) / 100;
const key = (merchant: string) => merchant.toUpperCase();
const today = () => isoDate(new Date());
const addDays = (day: string, days: number) => isoDate(new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY));
const dayCount = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY) + 1;

/** Recurring charges: [merchant, category, card, [days ago, amount][]] newest first. */
const RECURRING: {
  merchant: string;
  category: string;
  card: Card;
  charges: [number, number][];
  /** Default monthly. */
  cadence?: string;
  /** Charges older than the purchase pool (series only). */
  older?: [number, number][];
}[] = [
  { merchant: 'Lumen Streaming', category: 'subscriptions', card: CARD_B, charges: [[16, 17.99], [46, 17.99], [77, 14.99], [107, 14.99], [138, 14.99], [168, 14.99]] },
  { merchant: 'Northern Hydro', category: 'bills', card: CARD_A, charges: [[9, 131.4], [39, 96.2], [70, 101.8], [100, 94.6], [131, 98.1], [161, 92.35]] },
  { merchant: 'Cloudline Storage', category: 'subscriptions', card: CARD_B, charges: [[358, 99]], cadence: 'yearly', older: [[723, 99]] },
  { merchant: 'Peak Fitness Club', category: 'health', card: CARD_A, charges: [[5, 49], [35, 49], [66, 49], [96, 49], [127, 49], [157, 49]] },
  { merchant: 'Tempo Music', category: 'subscriptions', card: CARD_B, charges: [[20, 11.99], [50, 11.99], [81, 11.99], [111, 11.99], [142, 11.99], [172, 11.99]] },
  { merchant: 'Paperleaf News', category: 'subscriptions', card: CARD_B, charges: [[2, 8], [32, 8], [63, 8]] },
  // Conditions from the owner's review: a very long name, a five-figure yearly cost,
  // and a restaurant visited twice a year apart that the detector took for a yearly subscription.
  {
    merchant: 'Meadowbrook Community Recreation & Aquatic Centre Family Membership #00417-B',
    category: 'health',
    card: CARD_A,
    charges: [[12, 118.5], [42, 118.5], [73, 118.5], [103, 118.5]],
  },
  {
    merchant: 'Granite Mutual Home & Auto Insurance',
    category: 'bills',
    card: CARD_A,
    charges: [[7, 1284.5], [37, 1284.5], [68, 1284.5], [98, 1284.5], [129, 1284.5], [159, 1284.5], [190, 1284.5], [220, 1284.5]],
  },
  { merchant: 'Saffron Garden Kitchen', category: 'dining', card: CARD_B, charges: [[38, 61.3], [401, 58.75]], cadence: 'yearly' },
  { merchant: 'Quillpad Notes Pro', category: 'subscriptions', card: CARD_B, charges: [[24, 6.49], [115, 6.49], [206, 6.49]], cadence: 'quarterly' },
  { merchant: 'Driftwood Car Share', category: 'transport', card: CARD_A, charges: [[3, 12], [10, 12], [17, 12], [24, 12], [31, 12], [38, 12], [45, 12]], cadence: 'weekly' },
];

function buildPool(): PeriodTransaction[] {
  const rows: PeriodTransaction[] = [];
  const add = (age: number, merchant: string, category: string, amount: number, card: Card, extra: Partial<PeriodTransaction> = {}) => {
    rows.push({
      id: `bt_${merchant.replace(/[^a-z]/gi, '').slice(0, 4).toLowerCase()}_${age}_${rows.length}`,
      date: isoDaysAgo(age),
      merchant,
      merchantKey: key(merchant),
      amount: round2(amount),
      category,
      cardId: card.id,
      cardLabel: card.label,
      pending: false,
      source: 'plaid',
      ...extra,
    });
  };

  for (let age = 0; age <= HISTORY_DAYS; age += 1) {
    EVERYDAY.forEach(([merchant, category, typical, card, chance], m) => {
      // Dining runs hot lately, so the "above your usual" note has something behind it.
      const lift = category === 'dining' && age < 30 ? 1.7 : 1;
      if (noise(age, m + 3) >= chance * lift) return;
      add(age, merchant, category, typical * (0.55 + noise(age, m + 20) * 0.9), card, {
        pending: age === 0,
        source: m % 5 === 4 && age % 3 === 0 ? 'statement' : 'plaid',
      });
    });
  }
  for (const series of RECURRING) {
    for (const [age, amount] of series.charges) {
      if (age <= HISTORY_DAYS) add(age, series.merchant, series.category, amount, series.card);
    }
  }
  // The same amount twice on one card, a day apart.
  add(3, 'Harbourfront Bistro', 'dining', 42.1, CARD_A, { id: 'bt_dup_1' });
  add(2, 'Harbourfront Bistro', 'dining', 42.1, CARD_A, { id: 'bt_dup_2' });
  // Fee lines the bank posted for purchases in another currency.
  add(12, 'Foreign currency conversion fee', 'fees', 2.14, CARD_B, { id: 'bt_fx_1' });
  add(8, 'Foreign currency conversion fee', 'fees', 0.68, CARD_B, { id: 'bt_fx_2' });
  add(4, 'Foreign currency conversion fee', 'fees', 3.05, CARD_B, { id: 'bt_fx_3' });
  // A refund.
  add(6, 'Pinecone Outfitters', 'shopping', -40, CARD_B, { id: 'bt_refund_1' });
  add(1, 'Harbour Health Insurance', 'health', -120, { id: 'acc-cheq', label: 'Northgate Bank ••2201' });

  return rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? -1 : 1));
}

let pool: PeriodTransaction[] | null = null;
/** Every invented purchase, newest first. */
export const getPool = () => (pool ??= buildPool());

/** The account the invented deposits land on. */
export const CHEQUING_ID = 'acc-cheq';
let leftOut: string[] = [];
/** `?exclude=`: accounts left out of the answer being built. */
const setLeftOut = (url: URL) => {
  leftOut = (url.searchParams.get('exclude') ?? '').split(',');
};
const shownPool = () => getPool().filter((tx) => !leftOut.includes(tx.cardId));
const shownDeposits = () => (leftOut.includes(CHEQUING_ID) ? [] : DEPOSITS);

export const DEPOSITS: [number, string, number][] = [
  [6, 'Payroll deposit, Brightwater Studio', 3300],
  [11, 'e-Transfer from Sam Rivera', 300],
  [20, 'Payroll deposit, Brightwater Studio', 3300],
  ...Array.from({ length: 28 }, (_, i): [number, string, number] => [34 + i * 14, 'Payroll deposit, Brightwater Studio', 3300]),
];

function monthStart(day: string): string {
  return `${day.slice(0, 8)}01`;
}

function resolveRanges(
  preset: PeriodPreset,
  from: string | null,
  to: string | null,
): { period: DateRange; previous: DateRange } {
  const now = today();
  const range = (a: string, b: string): DateRange => ({ from: a, to: b, days: dayCount(a, b) });
  const before = (period: DateRange) => range(addDays(period.from, -period.days), addDays(period.from, -1));
  switch (preset) {
    case 'last_month': {
      const end = addDays(monthStart(now), -1);
      const period = range(monthStart(end), end);
      const prevEnd = addDays(period.from, -1);
      return { period, previous: range(monthStart(prevEnd), prevEnd) };
    }
    case 'last_30_days': {
      const period = range(addDays(now, -29), now);
      return { period, previous: before(period) };
    }
    case 'last_90_days': {
      const period = range(addDays(now, -89), now);
      return { period, previous: before(period) };
    }
    case 'year_to_date': {
      const period = range(`${now.slice(0, 4)}-01-01`, now);
      const lastYear = String(Number(now.slice(0, 4)) - 1);
      return { period, previous: range(`${lastYear}-01-01`, `${lastYear}${now.slice(4)}`) };
    }
    case 'custom': {
      const period = range(from ?? now, to ?? now);
      return { period, previous: before(period) };
    }
    default: {
      const period = range(monthStart(now), now);
      const prevEnd = addDays(period.from, -1);
      const prevStart = monthStart(prevEnd);
      const lastOfPrev = Number(prevEnd.slice(8, 10));
      const day = Math.min(Number(now.slice(8, 10)), lastOfPrev);
      return { period, previous: range(prevStart, `${prevStart.slice(0, 8)}${String(day).padStart(2, '0')}`) };
    }
  }
}

const inRange = (day: string, range: DateRange) => day >= range.from && day <= range.to;

function totalsFor(range: DateRange): PeriodTotals {
  const rows = shownPool().filter((tx) => inRange(tx.date, range));
  const deposits = shownDeposits().filter(([age]) => inRange(isoDaysAgo(age), range));
  return {
    spend: round2(rows.reduce((sum, tx) => sum + tx.amount, 0)),
    count: rows.length,
    refunds: round2(rows.reduce((sum, tx) => sum + (tx.amount < 0 ? -tx.amount : 0), 0)),
    moneyIn: deposits.reduce((sum, [, , amount]) => sum + amount, 0),
    moneyInCount: deposits.length,
  };
}

function dailyFor(range: DateRange): { date: string; total: number }[] {
  const totals = new Map<string, number>();
  for (const tx of shownPool()) {
    if (inRange(tx.date, range)) totals.set(tx.date, (totals.get(tx.date) ?? 0) + tx.amount);
  }
  return Array.from({ length: range.days }, (_, i) => {
    const date = addDays(range.from, i);
    return { date, total: round2(Math.max(0, totals.get(date) ?? 0)) };
  });
}

function grouped<K extends string>(rows: PeriodTransaction[], by: (tx: PeriodTransaction) => K) {
  const groups = new Map<K, { total: number; count: number; sample: PeriodTransaction }>();
  for (const tx of rows) {
    const group = groups.get(by(tx)) ?? { total: 0, count: 0, sample: tx };
    group.total += tx.amount;
    group.count += 1;
    groups.set(by(tx), group);
  }
  return groups;
}

const CUSTOM = [{ key: 'c_pet_care', label: 'Pet care' }];

function buildPeriod(preset: PeriodPreset, from: string | null, to: string | null, empty: boolean): SpendingPeriod {
  const { period, previous } = resolveRanges(preset, from, to);
  const historyStart = isoDaysAgo(HISTORY_DAYS);
  const coverage = empty || previous.to < historyStart ? 'none' : previous.from < historyStart ? 'partial' : 'full';
  const rows = empty ? [] : shownPool().filter((tx) => inRange(tx.date, period));
  const previousRows = coverage === 'none' ? [] : shownPool().filter((tx) => inRange(tx.date, previous));
  const has = coverage !== 'none';

  const categories = grouped(rows, (tx) => tx.category);
  const previousCategories = grouped(previousRows, (tx) => tx.category);
  const categoryKeys = new Set([...categories.keys(), ...previousCategories.keys()]);
  const merchants = grouped(rows, (tx) => tx.merchantKey);
  const previousMerchants = grouped(previousRows, (tx) => tx.merchantKey);
  const zero: PeriodTotals = { spend: 0, count: 0, refunds: 0, moneyIn: 0, moneyInCount: 0 };

  return {
    currency: 'CAD',
    generatedAt: new Date().toISOString(),
    timezone: 'America/Toronto',
    preset,
    period,
    previous: { ...previous, coverage },
    totals: empty ? zero : totalsFor(period),
    previousTotals: has ? totalsFor(previous) : null,
    daily: empty ? dailyFor(period).map((d) => ({ ...d, total: 0 })) : dailyFor(period),
    previousDaily: has ? dailyFor(previous) : null,
    byCategory: [...categoryKeys]
      .map((category) => ({
        category,
        total: round2(categories.get(category)?.total ?? 0),
        count: categories.get(category)?.count ?? 0,
        previousTotal: has ? round2(previousCategories.get(category)?.total ?? 0) : null,
      }))
      .sort((a, b) => b.total - a.total),
    byMerchant: [...merchants.entries()]
      .map(([merchantKey, group]) => ({
        merchantKey,
        merchant: group.sample.merchant,
        category: group.sample.category,
        total: round2(group.total),
        count: group.count,
        previousTotal: has ? round2(previousMerchants.get(merchantKey)?.total ?? 0) : null,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 200),
    transactions: rows.slice(0, 2000),
    transactionsTruncated: rows.length > 2000,
    moneyIn: empty
      ? []
      : shownDeposits().filter(([age]) => inRange(isoDaysAgo(age), period)).map(([age, description, amount], i) => ({
          id: `in-${i}`,
          date: isoDaysAgo(age),
          description,
          amount,
          accountLabel: 'Everyday Chequing ••0042',
          source: 'plaid' as const,
        })),
    otherCurrencies: empty ? [] : [{ currency: 'USD', spend: 64.2, previousSpend: has ? 41.5 : null, moneyIn: 0 }],
    customCategories: CUSTOM,
  };
}

const notDeployed = () => json({ error: { code: 'NOT_FOUND', message: 'Not found' }, requestId: 'fixture' }, 404);

/** GET /spending/period */
export function spendingPeriodFixture({ url, scenario }: FixtureRequest): SpendingPeriod | Response {
  if (scenario === 'legacy') return notDeployed();
  setLeftOut(url);
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');
  const preset = (url.searchParams.get('preset') ?? (from && to ? 'custom' : 'this_month')) as PeriodPreset;
  return buildPeriod(preset, from, to, scenario === 'empty');
}

/** The one hole in the invented records: a card statement nobody uploaded. */
const holesIn = (from: string, to: string): StatementHole[] => {
  const hole = { from: isoDaysAgo(150), to: isoDaysAgo(121) };
  if (leftOut.includes(CARD_B.id) || hole.from > to || hole.to < from) return [];
  return [{ accountId: CARD_B.id, label: CARD_B.label, kind: 'gap', from: hole.from > from ? hole.from : from, to: hole.to < to ? hole.to : to }];
};

/** GET /spending/review: from the same purchases and deposits as the period. */
export function spendingReviewFixture({ url, scenario }: FixtureRequest): SpendingReview | Response {
  if (scenario === 'legacy') return notDeployed();
  setLeftOut(url);
  const from = url.searchParams.get('from') ?? today();
  const to = url.searchParams.get('to') ?? today();
  const range = { from, to, days: dayCount(from, to) };
  const empty = scenario === 'empty';
  const rows = empty ? [] : shownPool().filter((tx) => inRange(tx.date, range));
  const sources = new Map<string, { total: number; count: number }>();
  for (const [age, name, amount] of empty ? [] : shownDeposits()) {
    if (!inRange(isoDaysAgo(age), range)) continue;
    const source = sources.get(name) ?? { total: 0, count: 0 };
    sources.set(name, { total: source.total + amount, count: source.count + 1 });
  }
  const months = range.days / 30.4;
  const invested = empty || leftOut.includes(CHEQUING_ID) ? 0 : round2(450 * Math.max(1, Math.round(months)));
  const [bought, sold, prices] = [invested + round2(210 * months), round2(95 * months), round2(620 * months)];
  const start = 84200 - round2(1400 * months);
  // A broker without past trades: known only for the last half year.
  const known = from >= isoDaysAgo(180);
  const compareFrom = url.searchParams.get('compareFrom');
  const compareTo = url.searchParams.get('compareTo');
  return {
    from,
    to,
    currency: 'CAD',
    invested,
    investedCount: invested > 0 ? Math.max(1, Math.round(months)) : 0,
    largest: rows
      .filter((tx) => tx.amount > 0)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 40)
      .map(({ id, date, merchant, merchantKey, amount, category, cardLabel }) => ({ id, date, merchant, merchantKey, amount, category, cardLabel })),
    incomeSources: [...sources].map(([name, s]) => ({ key: key(name), name, ...s })).sort((a, b) => b.total - a.total),
    investments: empty
      ? null
      : {
          currency: 'CAD',
          start: { date: from, value: start },
          end: { date: to, value: round2(start + bought - sold + prices) },
          change: round2(bought - sold + prices),
          bought,
          sold,
          income: round2(38 * months),
          priceChange: known ? prices : null,
          cashChange: 0,
          unknownSources: known ? [] : ['Lakeside Brokerage'],
          missingRates: [],
        },
    missingStatements: empty ? [] : holesIn(from, to),
    compareComplete: empty || !compareFrom || !compareTo || holesIn(compareFrom, compareTo).length === 0,
  };
}

/** GET /spending/monthly: a total per month and category, from the same purchases as the period. */
export function spendingMonthlyFixture({ url, scenario }: FixtureRequest): SpendingMonthly | Response {
  if (scenario === 'legacy') return notDeployed();
  setLeftOut(url);
  const count = Math.min(24, Math.max(2, Number(url.searchParams.get('months') ?? 12) || 12));
  const now = today();
  const months: string[] = [];
  let cursor = monthStart(now);
  for (let i = 0; i < count; i += 1) {
    months.unshift(cursor.slice(0, 7));
    cursor = monthStart(addDays(cursor, -1));
  }
  const rows = scenario === 'empty' ? [] : shownPool();
  const earliest = monthStart(isoDaysAgo(HISTORY_DAYS));
  // Finished months the history covers from their first day.
  const averaged = months.slice(0, -1).filter((month) => `${month}-01` > earliest);
  const averageOf = (totals: number[]) =>
    averaged.length === 0
      ? null
      : round2(averaged.reduce((sum, month) => sum + (totals[months.indexOf(month)] ?? 0), 0) / averaged.length);
  const byCategory = new Map<string, { totals: number[]; counts: number[] }>();
  const totals = months.map(() => 0);
  for (const tx of rows) {
    const index = months.indexOf(tx.date.slice(0, 7));
    if (index < 0) continue;
    const entry = byCategory.get(tx.category) ?? { totals: months.map(() => 0), counts: months.map(() => 0) };
    entry.totals[index] = (entry.totals[index] ?? 0) + tx.amount;
    entry.counts[index] = (entry.counts[index] ?? 0) + 1;
    byCategory.set(tx.category, entry);
    totals[index] = (totals[index] ?? 0) + tx.amount;
  }
  return {
    currency: 'CAD',
    generatedAt: new Date().toISOString(),
    timezone: 'America/Toronto',
    months,
    averagedMonths: scenario === 'empty' ? 0 : averaged.length,
    totals: totals.map(round2),
    income: months.map((month) =>
      scenario === 'empty' ? 0 : shownDeposits().reduce((sum, [age, , amount]) => sum + (isoDaysAgo(age).startsWith(month) ? amount : 0), 0),
    ),
    monthlyAverage: scenario === 'empty' ? null : averageOf(totals),
    categories: [...byCategory.entries()].map(([category, entry]) => ({
      category,
      totals: entry.totals.map(round2),
      counts: entry.counts,
      monthlyAverage: averageOf(entry.totals),
    })),
    customCategories: CUSTOM,
  };
}

/** Cancel plans made in this preview session, by series id. */
const cancelPlans = new Map<string, string>();

const CADENCE_DAYS: Record<string, number> = { weekly: 7, monthly: 30, quarterly: 91, yearly: 365 };
const PER_YEAR: Record<string, number> = { weekly: 52, monthly: 12, quarterly: 4, yearly: 1 };
const seriesId = (index: number) => `rec_${(index + 1).toString(16).padStart(16, '0')}`;

function buildSeries(): RecurringSeries[] {
  const now = today();
  return RECURRING.map((item, index) => {
    const cadence = item.cadence ?? 'monthly';
    const variable = item.merchant === 'Northern Hydro';
    const charges: [number, number][] = [...item.charges, ...(item.older ?? [])];
    const amounts = charges.map(([, amount]) => amount);
    const typical = variable ? ([...amounts].sort((a, b) => a - b)[Math.floor(amounts.length / 2)] ?? 0) : (amounts[0] ?? 0);
    const perYear = PER_YEAR[cadence] ?? 12;
    const [lastAge, lastAmount] = charges[0] ?? [0, 0];
    const id = seriesId(index);
    const plannedAt = cancelPlans.get(id);
    return {
      id,
      merchantKey: key(item.merchant),
      merchant: item.merchant,
      category: item.category,
      currency: 'CAD',
      cadence,
      amountType: variable ? 'variable' : 'fixed',
      typicalAmount: typical,
      monthlyEquivalent: round2((typical * perYear) / 12),
      yearlyCost: round2(typical * perYear),
      firstChargeDate: isoDaysAgo(charges[charges.length - 1]?.[0] ?? 0),
      chargeCount: charges.length,
      lastCharge: { id: `${id}-c0`, date: isoDaysAgo(lastAge), amount: lastAmount },
      expectedNextDate: addDays(now, (CADENCE_DAYS[cadence] ?? 30) - lastAge),
      status: 'active',
      cardLabel: item.card.label,
      recentCharges: charges.slice(0, 6).map(([age, amount], i) => ({
        id: `${id}-c${i}`,
        date: isoDaysAgo(age),
        amount,
        pending: false,
      })),
      plannedCancel: plannedAt ? { plannedAt } : null,
    };
  });
}

function buildFlags(series: RecurringSeries[]): InsightFlag[] {
  const find = (merchant: string) => series.find((s) => s.merchant === merchant) as RecurringSeries;
  const stream = find('Lumen Streaming');
  const hydro = find('Northern Hydro');
  const cloud = find('Cloudline Storage');
  const news = find('Paperleaf News');
  const base = (s: RecurringSeries) => ({
    currency: 'CAD',
    seriesId: s.id,
    merchantKey: s.merchantKey,
    merchant: s.merchant,
    category: s.category,
    dismissed: false,
  });
  const renewIn = Math.max(0, dayCount(today(), cloud.expectedNextDate) - 1);
  const month = today().slice(0, 7);
  const dining = getPool().filter((tx) => tx.category === 'dining');
  const diningRecent = round2(dining.filter((tx) => tx.date >= isoDaysAgo(29)).reduce((sum, tx) => sum + tx.amount, 0));
  const diningAverage = round2(
    dining.filter((tx) => tx.date < isoDaysAgo(29) && tx.date >= isoDaysAgo(119)).reduce((sum, tx) => sum + tx.amount, 0) / 3,
  );

  return [
    {
      ...base(cloud),
      id: `renewal_due:${cloud.id}:${cloud.expectedNextDate}`,
      kind: 'renewal_due',
      date: cloud.expectedNextDate,
      facts: { kind: 'renewal_due', expectedDate: cloud.expectedNextDate, daysUntil: renewIn, amount: 99, cadence: 'yearly' },
    },
    {
      id: `duplicate_charge:b57417aa3429:${isoDaysAgo(3)}:4210`,
      kind: 'duplicate_charge',
      date: isoDaysAgo(2),
      currency: 'CAD',
      seriesId: null,
      merchantKey: key('Harbourfront Bistro'),
      merchant: 'Harbourfront Bistro',
      category: 'dining',
      dismissed: false,
      facts: {
        kind: 'duplicate_charge',
        amount: 42.1,
        dates: [isoDaysAgo(3), isoDaysAgo(2)],
        transactionIds: ['bt_dup_1', 'bt_dup_2'],
        cardLabel: CARD_A.label,
      },
    },
    {
      ...base(hydro),
      id: `bill_above_usual:${hydro.id}:${isoDaysAgo(9)}`,
      kind: 'bill_above_usual',
      date: isoDaysAgo(9),
      facts: { kind: 'bill_above_usual', amount: 131.4, usualAmount: 96.2, date: isoDaysAgo(9), percentAbove: 36.6, cadence: 'monthly' },
    },
    {
      id: `fx_fee:CAD:${month}`,
      kind: 'fx_fee',
      date: isoDaysAgo(4),
      currency: 'CAD',
      seriesId: null,
      merchantKey: null,
      merchant: null,
      category: 'fees',
      dismissed: false,
      facts: { kind: 'fx_fee', month, total: 5.87, count: 3, transactionIds: ['bt_fx_1', 'bt_fx_2', 'bt_fx_3'] },
    },
    {
      id: `category_high:dining:${month}`,
      kind: 'category_high',
      date: today(),
      currency: 'CAD',
      seriesId: null,
      merchantKey: null,
      merchant: null,
      category: 'dining',
      dismissed: false,
      facts: {
        kind: 'category_high',
        category: 'dining',
        amount: diningRecent,
        averageAmount: diningAverage,
        percentAbove: diningAverage > 0 ? round2((diningRecent / diningAverage - 1) * 100) : 0,
        windowDays: 30,
        from: isoDaysAgo(29),
        to: today(),
      },
    },
    {
      ...base(news),
      id: `new_recurring:${news.id}:${isoDaysAgo(63)}`,
      kind: 'new_recurring',
      date: isoDaysAgo(2),
      facts: { kind: 'new_recurring', firstChargeDate: isoDaysAgo(63), amount: 8, cadence: 'monthly', yearlyCost: 96 },
    },
    {
      ...base(stream),
      id: `price_increase:${stream.id}:${isoDaysAgo(46)}`,
      kind: 'price_increase',
      date: isoDaysAgo(46),
      facts: {
        kind: 'price_increase',
        oldAmount: 14.99,
        newAmount: 17.99,
        since: isoDaysAgo(46),
        increase: 3,
        increasePercent: 20.01,
        yearlyImpact: 36,
        cadence: 'monthly',
      },
    },
    // A rule kind this web build has no template for: it must still render.
    {
      id: `loyalty_points_expiring:${key('Pinecone Outfitters')}:${month}`,
      kind: 'loyalty_points_expiring',
      date: isoDaysAgo(1),
      currency: 'CAD',
      seriesId: null,
      merchantKey: key('Pinecone Outfitters'),
      merchant: 'Pinecone Outfitters',
      category: 'shopping',
      dismissed: false,
      facts: { kind: 'loyalty_points_expiring', amount: 25 },
    },
  ];
}

function buildRecurring(empty: boolean): RecurringResponse {
  const series = empty ? [] : buildSeries();
  const now = today();
  const upcoming = series
    .map((s) => ({ s, daysUntil: dayCount(now, s.expectedNextDate) - 1 }))
    .filter(({ daysUntil }) => daysUntil >= 0 && daysUntil < 14)
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .map(({ s, daysUntil }) => ({
      seriesId: s.id,
      merchant: s.merchant,
      category: s.category,
      cadence: s.cadence,
      expectedDate: s.expectedNextDate,
      daysUntil,
      amount: s.typicalAmount,
      currency: s.currency,
      plannedCancel: s.plannedCancel !== null,
    }));
  return {
    currency: 'CAD',
    generatedAt: new Date().toISOString(),
    timezone: 'America/Toronto',
    since: isoDaysAgo(760),
    recurring: [...series].sort((a, b) => b.yearlyCost - a.yearlyCost),
    upcoming,
    flags: empty ? [] : buildFlags(series),
    savings: {
      currency: 'CAD',
      yearly: empty ? 0 : 36 + 99 + 96,
      oneOff: empty ? 0 : round2(42.1 + (131.4 - 96.2) + 5.87),
      plannedCancelYearly: round2(series.filter((s) => s.plannedCancel).reduce((sum, s) => sum + s.yearlyCost, 0)),
      flaggedSeries: empty ? 0 : 3,
      otherCurrencies: [],
    },
    muted: [],
    customCategories: CUSTOM,
  };
}

/** GET /spending/recurring */
export function spendingRecurringFixture({ scenario }: FixtureRequest): RecurringResponse | Response {
  if (scenario === 'legacy') return notDeployed();
  // As the backend does: a series marked "not a subscription" leaves the lists
  // and the totals and is returned in `hidden`.
  const { data, hidden } = withoutHiddenSeries(buildRecurring(scenario === 'empty'), currentInsightPreferences().dismissed);
  return { ...data, hidden };
}

/** POST /spending/recurring/cancel-plan */
export function cancelPlanFixture({ body, scenario }: FixtureRequest): CancelPlanResponse | Response {
  if (scenario === 'legacy') return notDeployed();
  const request = (body ?? {}) as { seriesId?: string; planned?: boolean };
  const id = request.seriesId ?? '';
  if (request.planned) {
    if (!buildSeries().some((s) => s.id === id)) return notDeployed();
    if (!cancelPlans.has(id)) cancelPlans.set(id, new Date().toISOString());
  } else {
    cancelPlans.delete(id);
  }
  const plannedAt = cancelPlans.get(id);
  return { seriesId: id, plannedCancel: plannedAt ? { plannedAt } : null };
}
