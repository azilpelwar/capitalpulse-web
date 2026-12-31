/**
 * Invented answers for `/spending/transactions` in the DEV preview: the same
 * purchases and deposits as the period, plus the kinds that are in no total.
 * An answer given in the preview is kept until the page is reloaded; it moves
 * the transaction in this list, not the totals of the other fixtures.
 */
import { json, type FixtureRequest } from '@/dev/fixtureFetch';
import { isoDaysAgo } from '@/dev/fixtures/dates';
import { CHEQUING_ID, DEPOSITS, getPool } from '@/dev/fixtures/spendingPeriod';
import type {
  Attention,
  CountsAs,
  CountsAsRequest,
  SpendingTransactionItem,
  TransactionList,
  TransactionType,
} from '@/features/spending/transactionContract';
import { TRANSACTION_TYPES } from '@/features/spending/transactionContract';

const CHEQUING = { cardId: CHEQUING_ID, cardLabel: 'Northgate Bank ••2201' };
const SAVINGS = { cardId: 'acc-inr', cardLabel: 'Meridian Bank ••7003' };

type Extra = Pick<SpendingTransactionItem, 'merchant' | 'description' | 'amount' | 'direction' | 'countsAs' | 'reason'> &
  Partial<SpendingTransactionItem> & { age: number };

const EXTRA: Extra[] = [
  { age: 1, merchant: 'Harbour Health Insurance', description: 'HEALTH/DENTAL CLAIM HARBOUR 100200', amount: 120, direction: 'in', countsAs: 'refund', reason: 'default', category: 'health' },
  { age: 2, merchant: 'NEFT transfer', description: 'NEFT/MB/000111222333/A', amount: 768, original: { amount: 48000, currency: 'INR' }, direction: 'out', countsAs: 'unsure', reason: 'unknown_transfer', namesPayee: false, ...SAVINGS },
  { age: 4, merchant: 'Juniper card payment', description: 'ONLINE BANKING PAYMENT JUNIPER 8821', amount: 1240, direction: 'out', countsAs: 'transfer', reason: 'matched', pairedWith: { id: 'other-half', cardLabel: 'Juniper Card Services ••8821' } },
  { age: 5, merchant: 'Meridian Mutual Fund', description: 'ACH-DR-MERIDIAN MUTUAL FUND', amount: 64, original: { amount: 4000, currency: 'INR' }, direction: 'out', countsAs: 'investment', reason: 'investing', ...SAVINGS },
  { age: 7, merchant: 'Robin Osei', description: 'TRANSFER RECEIVED ROBIN OSEI K7Q2', amount: 450, direction: 'in', countsAs: 'unsure', reason: 'unknown_transfer' },
  { age: 9, merchant: 'Lakeshore Card', description: 'BILL PMT LAKESHORE CARD', amount: 310.55, direction: 'out', countsAs: 'unsure', reason: 'unknown_card' },
  { age: 35, merchant: 'Meridian Mutual Fund', description: 'ACH-DR-MERIDIAN MUTUAL FUND', amount: 64.4, original: { amount: 4000, currency: 'INR' }, direction: 'out', countsAs: 'investment', reason: 'investing', ...SAVINGS },
  { age: 38, merchant: 'Lakeshore Card', description: 'BILL PMT LAKESHORE CARD', amount: 288.1, direction: 'out', countsAs: 'unsure', reason: 'unknown_card' },
];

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
  return { currency: 'CAD', total: items.length, items: items.sort((a, b) => b.amount - a.amount) };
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
  return {
    currency: 'CAD',
    page,
    pageSize,
    total: shown.length,
    counts: Object.fromEntries(TRANSACTION_TYPES.map((type) => [type, inType(type).length])) as Record<TransactionType, number>,
    totals: { spending: sum('spending') - sum('refund'), income: sum('income') },
    unconverted: 0,
    accounts: [...new Map(all().map((tx) => [tx.cardId, { id: tx.cardId, label: tx.cardLabel }])).values()],
    transactions: shown.slice((page - 1) * pageSize, page * pageSize),
  };
}

/** PUT /spending/transactions */
export function setCountsAsFixture({ body }: FixtureRequest): { appliedTo: 'one' | 'all' } | Response {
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
