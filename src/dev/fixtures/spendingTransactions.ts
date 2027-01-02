/**
 * Invented answers for `/spending/transactions` in the DEV preview: the same
 * purchases and deposits as the period, plus the kinds that are in no total.
 * An answer given in the preview is kept until the page is reloaded; it moves
 * the transaction in this list, not the totals of the other fixtures.
 */
import { json, type FixtureRequest } from '@/dev/fixtureFetch';
import { isoDaysAgo } from '@/dev/fixtures/dates';
import { CHEQUING_ID, DEPOSITS, getPool } from '@/dev/fixtures/spendingPeriod';
import { categoryLabel } from '@/features/spending/categories';
import { changeCovers, hasCategory, withChange } from '@/features/spending/countsAs';
import type {
  Attention,
  BulkRequest,
  BulkResult,
  CountsAs,
  CountsAsRequest,
  SpendingTransactionItem,
  TransactionList,
  TransactionSort,
  TransactionType,
} from '@/features/spending/transactionContract';
import { TRANSACTION_TYPES } from '@/features/spending/transactionContract';

const CHEQUING = { cardId: CHEQUING_ID, cardLabel: 'Northgate Bank ••2201' };
const SAVINGS = { cardId: 'acc-inr', cardLabel: 'Meridian Bank ••7003' };

type Extra = Pick<SpendingTransactionItem, 'merchant' | 'description' | 'amount' | 'direction' | 'countsAs' | 'reason'> &
  Partial<SpendingTransactionItem> & { age: number };

const EXTRA: Extra[] = [
  { age: 2, merchant: 'NEFT transfer', description: 'NEFT/MB/000111222333/A', amount: 768, original: { amount: 48000, currency: 'INR' }, direction: 'out', countsAs: 'unsure', reason: 'unknown_transfer', namesPayee: false, ...SAVINGS },
  { age: 4, merchant: 'Juniper card payment', description: 'ONLINE BANKING PAYMENT JUNIPER 8821', amount: 1240, direction: 'out', countsAs: 'transfer', reason: 'matched', pairedWith: { id: 'other-half', cardLabel: 'Juniper Card Services ••8821' } },
  { age: 5, merchant: 'Meridian Mutual Fund', description: 'ACH-DR-MERIDIAN MUTUAL FUND', amount: 64, original: { amount: 4000, currency: 'INR' }, direction: 'out', countsAs: 'investment', reason: 'investing', ...SAVINGS },
  { age: 7, merchant: 'Robin Osei', description: 'TRANSFER RECEIVED ROBIN OSEI K7Q2', amount: 450, direction: 'in', countsAs: 'unsure', reason: 'unknown_transfer' },
  { age: 9, merchant: 'Lakeshore Card', description: 'BILL PMT LAKESHORE CARD', amount: 310.55, direction: 'out', countsAs: 'unsure', reason: 'unknown_card' },
  { age: 35, merchant: 'Meridian Mutual Fund', description: 'ACH-DR-MERIDIAN MUTUAL FUND', amount: 64.4, original: { amount: 4000, currency: 'INR' }, direction: 'out', countsAs: 'investment', reason: 'investing', ...SAVINGS },
  { age: 38, merchant: 'Lakeshore Card', description: 'BILL PMT LAKESHORE CARD', amount: 288.1, direction: 'out', countsAs: 'unsure', reason: 'unknown_card' },
];

/** Rent sent by hand and a lease that prints a code: nothing says what they are. */
const REPEATING = ['Jordan Example', 'QXLMV'];
for (const [i, name] of REPEATING.entries()) {
  for (let month = 0; month < 5; month += 1) {
    EXTRA.push({ age: 3 + i * 4 + month * 30, merchant: name, description: i === 0 ? 'E-TRANSFER SENT JORDAN EXAMPLE K7Q2ZD' : 'QXLMV 000412', amount: i === 0 ? 1650 : 389.2, direction: 'out', countsAs: 'spending', reason: 'default' });
  }
}
/** Kept in the category they have: an answer too. */
let answered: ReadonlySet<string> = new Set();

const COUNTED: Record<CountsAsRequest['treatAs'], (direction: 'out' | 'in') => CountsAs> = {
  count: (direction) => (direction === 'out' ? 'spending' : 'income'),
  leave_out: () => 'transfer',
  refund: () => 'refund',
  investment: () => 'investment',
};

let rows: SpendingTransactionItem[] | null = null;

function build(): SpendingTransactionItem[] {
  const base = { currency: 'CAD', pending: false, source: 'statement' as const, pairedWith: null, namesPayee: true, category: 'other', ...CHEQUING };
  return [
    ...getPool().map((tx) => ({
      ...base,
      id: tx.id,
      date: tx.date,
      merchant: tx.merchant,
      description: `${tx.merchant.toUpperCase()} #0412`,
      amount: Math.abs(tx.amount),
      direction: tx.amount < 0 ? ('in' as const) : ('out' as const),
      countsAs: tx.amount < 0 ? ('refund' as const) : ('spending' as const),
      reason: 'default',
      category: tx.category,
      cardId: tx.cardId,
      cardLabel: tx.cardLabel,
      pending: tx.pending,
      source: tx.source,
    })),
    ...DEPOSITS.map(([age, merchant, amount], i) => ({
      ...base,
      id: `in-${i}`,
      date: isoDaysAgo(age),
      merchant,
      description: merchant.toUpperCase(),
      amount,
      direction: 'in' as const,
      countsAs: 'income' as const,
      reason: 'default',
    })),
    ...EXTRA.map(({ age, ...tx }, i) => ({ ...base, id: `extra-${i}`, date: isoDaysAgo(age), ...tx })),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}
const all = () => (rows ??= build());

function attention(exclude: string[]): Attention {
  const groups = new Map<string, SpendingTransactionItem[]>();
  for (const tx of all().filter((t) => t.countsAs === 'unsure' && !exclude.includes(t.cardId))) {
    const key = tx.namesPayee ? tx.merchant : tx.id;
    groups.set(key, [...(groups.get(key) ?? []), tx]);
  }
  const items = [...groups.values()].map((group) => {
    const first = group[0] as SpendingTransactionItem;
    return {
      transactionId: first.id,
      merchant: first.merchant,
      description: first.description,
      direction: first.direction,
      reason: first.reason,
      count: group.length,
      amount: group.reduce((sum, tx) => sum + tx.amount, 0),
      currency: first.currency,
      ...(first.original ? { original: first.original } : {}),
      firstDate: (group[group.length - 1] as SpendingTransactionItem).date,
      lastDate: first.date,
      cardLabel: first.cardLabel,
      namesPayee: first.namesPayee,
    };
  });
  const repeating = REPEATING.flatMap((name) => {
    const paid = all().filter((tx) => tx.merchant === name && tx.category === 'other' && !answered.has(name) && !exclude.includes(tx.cardId));
    const last = paid[0];
    if (!last) return [];
    return [{
      transactionId: last.id, merchantKey: name.toUpperCase(), merchant: name, cadence: 'monthly', typicalAmount: last.amount, currency: 'CAD',
      count: paid.length, total: paid.reduce((sum, tx) => sum + tx.amount, 0), firstDate: (paid[paid.length - 1] ?? last).date, lastDate: last.date,
      cardLabel: last.cardLabel, category: last.category,
    }];
  });
  return { currency: 'CAD', total: items.length, repeating, items: items.sort((a, b) => b.amount - a.amount) };
}

/** GET /spending/transactions */
export function transactionsFixture({ url, scenario }: FixtureRequest): TransactionList | Attention | Response {
  if (scenario === 'legacy') return json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404);
  if (url.searchParams.get('view') === 'attention') {
    return scenario === 'empty' ? { currency: 'CAD', total: 0, items: [] } : attention((url.searchParams.get('exclude') ?? '').split(','));
  }
  const get = (name: string) => url.searchParams.get(name) ?? '';
  const words = get('q').toLowerCase().split(/\s+/).filter(Boolean);
  const ids = get('ids') ? new Set(get('ids').split(',')) : null;
  const base = (scenario === 'empty' ? [] : all()).filter(
    (tx) =>
      (!get('from') || tx.date >= get('from')) &&
      (!get('to') || tx.date <= get('to')) &&
      !get('exclude').split(',').includes(tx.cardId) &&
      (!get('category') || (tx.category === get('category') && (tx.countsAs === 'spending' || tx.countsAs === 'refund'))) &&
      (!get('merchant') || tx.merchant.toUpperCase() === get('merchant')) &&
      (!ids || ids.has(tx.id)) &&
      words.every((word) => `${tx.merchant} ${tx.description} ${tx.cardLabel} ${tx.amount.toFixed(2)}`.toLowerCase().includes(word)),
  );
  const inType = (type: TransactionType) =>
    base.filter((tx) => type === 'all' || tx.countsAs === type || (type === 'spending' && tx.countsAs === 'refund'));
  const shown = inType((get('type') || 'all') as TransactionType);
  const sum = (kind: CountsAs) => shown.reduce((total, tx) => total + (tx.countsAs === kind ? tx.amount : 0), 0);
  const page = Number(get('page') || 1);
  const pageSize = Number(get('pageSize') || 50);
  const sort = (get('sort') || 'date') as TransactionSort;
  if (sort !== 'date' || get('direction') === 'asc') {
    const sign = get('direction') === 'desc' ? -1 : 1;
    const value = (tx: SpendingTransactionItem) =>
      ({ date: tx.date, amount: tx.amount, name: tx.merchant, category: hasCategory(tx) ? categoryLabel(tx.category) : `~${tx.countsAs}`, account: tx.cardLabel })[sort];
    shown.sort((a, b) => {
      const [x, y] = [value(a), value(b)];
      return sign * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y)));
    });
  }
  return {
    currency: 'CAD',
    page,
    pageSize,
    total: shown.length,
    counts: Object.fromEntries(TRANSACTION_TYPES.map((type) => [type, inType(type).length])) as Record<TransactionType, number>,
    totals: { spending: sum('spending') - sum('refund'), income: sum('income') },
    unconverted: 0,
    currencies: ['CAD', 'INR'],
    categories: [...new Set((scenario === 'empty' ? [] : all()).filter(hasCategory).map((tx) => tx.category))],
    accounts: [...new Map(all().map((tx) => [tx.cardId, { id: tx.cardId, label: tx.cardLabel }])).values()],
    transactions: shown.slice((page - 1) * pageSize, page * pageSize),
  };
}

/** PUT /spending/transactions */
export function setCountsAsFixture({ body }: FixtureRequest): { appliedTo: 'one' | 'all' } | BulkResult | { restored: number } | Response {
  if ('undo' in (body as object)) {
    rows = (body as { undo: SpendingTransactionItem[] }).undo;
    answered = new Set();
    return { restored: 1 };
  }
  if ('ids' in (body as object)) {
    const { ids, category, treatAs, applyTo } = body as BulkRequest;
    const before = all();
    if (category && applyTo === 'all') answered = new Set([...answered, ...before.filter((tx) => ids.includes(tx.id)).map((tx) => tx.merchant)]);
    const reached = changeCovers(before.filter((tx) => ids.includes(tx.id)), applyTo);
    rows = before.map((tx) => (reached(tx) ? withChange(tx, category, treatAs) : tx));
    const touched = before.filter((tx) => reached(tx) && !tx.pairedWith && (treatAs || hasCategory(tx)));
    const changed = touched.filter((tx) => ids.includes(tx.id)).length;
    return { changed, alsoChanged: touched.length - changed, skipped: ids.length - changed, undo: before };
  }
  const { transactionId, treatAs, applyTo } = body as CountsAsRequest;
  const target = all().find((tx) => tx.id === transactionId);
  if (!target) return json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404);
  const everyone = applyTo === 'all' && target.namesPayee;
  rows = all().map((tx) =>
    tx.id === transactionId || (everyone && tx.merchant === target.merchant && tx.direction === target.direction)
      ? { ...tx, countsAs: COUNTED[treatAs](tx.direction), reason: 'you' }
      : tx,
  );
  return { appliedTo: everyone ? 'all' : 'one' };
}
