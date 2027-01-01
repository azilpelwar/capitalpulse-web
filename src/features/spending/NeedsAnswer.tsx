import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppIcon } from '@/design/Icons';
import type { CustomCategory, MatchDecision, SpendingMatch, SpendingSource } from '@/features/spending/contract';
import { countChoices } from '@/features/spending/countsAs';
import { displayMerchant, formatMoney, formatShortDate } from '@/features/spending/format';
import type { StatementHole } from '@/features/spending/periodContract';
import { formatRange } from '@/features/spending/spendingView';
import { CategoryPicker } from '@/features/spending/CategoryPicker';
import { CATEGORY_META } from '@/features/spending/categories';
import { cadenceLabel } from '@/features/spending/spendingInsights';
import type { AttentionItem, CountsAsRequest, UnnamedPayment } from '@/features/spending/transactionContract';

const FIRST = 3;
const STEP = 10;

const MATCH_QUESTION: Record<SpendingMatch['type'], { title: string; why: string; yes: string; no: string }> = {
  duplicate: { title: 'Is this one transaction or two?', why: 'Until you answer, both count.', yes: 'One', no: 'Two' },
  dropped: { title: 'Did this ever go through?', why: 'It was in a bank email but never reached the account. It counts until you answer.', yes: 'No, leave it out', no: 'Yes, count it' },
  card_payment: { title: 'Did this pay your card?', why: 'The amounts and dates fit, but that could be chance.', yes: 'Yes', no: 'No' },
  transfer: { title: 'Is this a move between your own accounts?', why: 'The amounts and dates fit, but that could be chance.', yes: 'Yes', no: 'No' },
};

const WHY: Record<string, (item: AttentionItem) => string> = {
  unknown_card: () => "It pays a card that isn't among your accounts, so what was bought can't be seen.",
  unknown_transfer: (item) =>
    item.direction === 'out'
      ? `It left ${item.cardLabel}, and none of your other accounts received it.`
      : `It came into ${item.cardLabel}, and none of your other accounts sent it.`,
};

function amountOf(item: AttentionItem): string {
  const amount = formatMoney(item.amount, item.currency);
  return item.original ? `${formatMoney(item.original.amount, item.original.currency)} (${amount})` : amount;
}

function titleOf(item: AttentionItem): string {
  const name = displayMerchant(item.merchant);
  const [what, link] = item.direction === 'out' ? ['payment', 'to'] : ['deposit', 'from'];
  if (!item.namesPayee) return `What was the ${amountOf(item)} ${what} on ${formatShortDate(item.lastDate)}?`;
  if (item.count === 1) return `What was the ${amountOf(item)} ${what} ${link} ${name} on ${formatShortDate(item.lastDate)}?`;
  return `What are the ${item.count} ${what}s ${link} ${name}? ${amountOf(item)} in all`;
}

/** What a payment of this kind usually is; every other category is in the list. */
const LIKELY = ['housing', 'vehicle', 'loans'] as const;

interface NeedsAnswerProps {
  /** Transactions whose answer changes a total. */
  items: readonly AttentionItem[];
  /** Payments that repeat and have no category that says what they are for. */
  repeating?: readonly UnnamedPayment[];
  customCategories?: readonly CustomCategory[];
  /** A category for the whole name, past and later payments. */
  onName: (payment: UnnamedPayment, category: string) => Promise<void>;
  onCreateCategory: (label: string) => Promise<CustomCategory>;
  /** Opens every transaction that is not sure, where many can be answered at once. */
  onSeeAll: () => void;
  /** Questions there are beyond `items`. */
  moreItems?: number;
  /** Pairs that fit, but not surely. */
  matches: readonly SpendingMatch[];
  /** Accounts that stopped updating. */
  brokenSources: readonly SpendingSource[];
  /** Statements missing in the dates on screen. */
  missingStatements?: readonly StatementHole[];
  onCount: (request: CountsAsRequest) => Promise<void>;
  onMatch: (match: SpendingMatch, decision: MatchDecision) => Promise<void>;
  onOpen: (transactionId: string) => void;
}

/**
 * The one place for what needs the user: only things whose answer changes a
 * figure. Gone when there is nothing to ask.
 */
export function NeedsAnswer({ items, repeating = [], customCategories = [], onName, onCreateCategory, onSeeAll, moreItems = 0, matches, brokenSources, missingStatements = [], onCount, onMatch, onOpen }: NeedsAnswerProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState(FIRST);
  const total = repeating.length + items.length + moreItems + matches.length + brokenSources.length + missingStatements.length;
  if (total === 0) return null;

  const save = async (work: () => Promise<void>): Promise<boolean> => {
    setSaving(true);
    setError(null);
    try {
      await work();
      return true;
    } catch {
      setError("Couldn't save your answer. Try again.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const button = (label: string, name: string, onClick: () => void) => (
    <button
      key={label}
      type="button"
      disabled={saving}
      aria-label={`${label}: ${name}`}
      onClick={onClick}
      className="min-h-10 rounded-cp border border-cp-border bg-cp-card px-3 text-[13px] font-medium text-cp-text transition-colors hover:border-cp-accent hover:text-cp-accent disabled:opacity-50"
    >
      {label}
    </button>
  );

  const rows = [
    ...brokenSources.map((source) => ({
      key: `source|${source.source}|${source.institution}`,
      title: source.status === 'login_required' ? `Reconnect ${source.institution}` : `${source.institution} didn't update last time`,
      why: 'New transactions from it are missing until this is fixed.',
      actions: (
        <Link
          to="/connections"
          className="inline-flex min-h-10 items-center rounded-cp border border-cp-border px-3 text-[13px] font-medium text-cp-text hover:border-cp-accent hover:text-cp-accent"
        >
          Open Connections
        </Link>
      ),
    })),
    ...missingStatements.map((hole) => {
      const title = `${hole.label} has no statement for ${formatRange(hole.from, hole.to)}`;
      return {
        key: `statement|${hole.accountId}|${hole.from}`,
        title,
        why: 'Its transactions in those days are missing, so what you spent and earned can be higher.',
        actions: (
          <Link
            to="/connections"
            aria-label={`Upload statements: ${title}`}
            className="inline-flex min-h-10 items-center rounded-cp border border-cp-border px-3 text-[13px] font-medium text-cp-text hover:border-cp-accent hover:text-cp-accent"
          >
            Upload statements
          </Link>
        ),
      };
    }),
    ...repeating.map((payment) => {
      const title = `What is the ${formatMoney(payment.typicalAmount, payment.currency)} to ${displayMerchant(payment.merchant)}?`;
      return {
        key: `repeating|${payment.merchantKey}|${payment.transactionId}`,
        title,
        why: (
          <>
            {cadenceLabel(payment.cadence)}, {payment.count} payments since {formatRange(payment.firstDate, payment.firstDate)},{' '}
            {formatMoney(payment.total, payment.currency)} in all. Your answer covers past and later ones.{' '}
            <button type="button" onClick={() => onOpen(payment.transactionId)} className="inline-flex min-h-8 min-w-10 items-center font-medium text-cp-accent hover:underline">
              See it
            </button>
          </>
        ),
        actions: (
          <>
            {LIKELY.map((key) => button(CATEGORY_META[key].label, title, () => void save(() => onName(payment, key))))}
            <span className="w-44">
              <CategoryPicker
                label={`Another category: ${title}`}
                placeholder="Another category"
                value=""
                custom={customCategories}
                disabled={saving}
                onPick={(key) => void save(() => onName(payment, key))}
                onCreate={(name) => save(async () => onName(payment, (await onCreateCategory(name)).key))}
              />
            </span>
            {button(`Leave in ${(CATEGORY_META as Record<string, { label: string }>)[payment.category]?.label ?? 'Other'}`, title, () => void save(() => onName(payment, payment.category)))}
          </>
        ),
      };
    }),
    ...items.map((item) => {
      const title = titleOf(item);
      return {
        key: item.transactionId,
        title,
        why: (
          <>
            {WHY[item.reason]?.(item) ?? 'Nothing says what it was.'} Not counted for now.{' '}
            <button type="button" onClick={() => onOpen(item.transactionId)} className="inline-flex min-h-8 min-w-10 items-center font-medium text-cp-accent hover:underline">
              See it
            </button>
          </>
        ),
        actions: countChoices(item.direction).map((choice) =>
          button(choice.label, title, () =>
            void save(() => onCount({ transactionId: item.transactionId, treatAs: choice.treatAs, applyTo: item.namesPayee ? 'all' : 'one' })),
          ),
        ),
      };
    }),
    ...matches.map((match) => {
      const words = MATCH_QUESTION[match.type];
      const sides = [match.a, match.b].filter((side) => side !== null);
      const title = `${words.title} ${formatMoney(match.amount, match.currency)}`;
      return {
        key: `${match.a.id}|${match.b?.id ?? ''}`,
        title,
        why: (
          <>
            {sides.map((side) => `${displayMerchant(side.description || 'No description')}, ${formatShortDate(side.date)}, ${side.account}`).join(' and ')}. {words.why}
          </>
        ),
        actions: [
          button(words.yes, title, () => void save(() => onMatch(match, 'same'))),
          button(words.no, title, () => void save(() => onMatch(match, 'separate'))),
        ],
      };
    }),
  ];
  const hidden = Math.max(0, rows.length - limit);

  return (
    <section aria-labelledby="needs-answer" data-testid="needs-answer" className="min-w-0 rounded-cp-md border border-cp-accent bg-cp-card px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="needs-answer" className="m-0 flex items-center gap-2 text-base font-medium tracking-tight text-cp-text">
          <AppIcon name="bell" size={16} color="var(--cp-accent)" />
          Needs your answer ({total})
        </h2>
        <span className="text-[13px] text-cp-muted">Only things that change your totals or what they are made of</span>
      </div>
      {error ? (
        <p role="alert" className="m-0 mt-2 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
      <ul className="m-0 mt-2 list-none divide-y divide-cp-border p-0">
        {rows.slice(0, limit).map((row) => (
          <li key={row.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-72">
              <p className="m-0 break-words text-sm font-medium text-cp-text">{row.title}</p>
              <p className="m-0 mt-0.5 break-words text-[13px] text-cp-muted">{row.why}</p>
            </div>
            <div className="flex flex-wrap gap-2">{row.actions}</div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-x-5">
        {hidden > 0 ? (
          <button
            type="button"
            onClick={() => setLimit((n) => n + STEP)}
            className="inline-flex min-h-10 items-center text-[13px] font-medium text-cp-accent hover:underline"
          >
            Show {Math.min(hidden, STEP)} more
          </button>
        ) : null}
        {items.length + moreItems > FIRST ? (
          <button type="button" onClick={onSeeAll} className="inline-flex min-h-10 items-center text-[13px] font-medium text-cp-accent hover:underline">
            Answer several at once
          </button>
        ) : null}
      </div>
    </section>
  );
}
