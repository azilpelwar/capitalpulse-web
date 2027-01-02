import type { ReactNode } from 'react';
import { HideAmountsToggle } from '@/design/HideAmountsToggle';
import { formatMoney, formatMonthDelta, formatShortDate } from '@/features/spending/format';
import { noComparison, otherHoles, percent, percents, splitIncome } from '@/features/spending/overviewMath';
import type { SpendingReview, StatementHole } from '@/features/spending/periodContract';
import { formatRange, formatShortRange, type SpendingView } from '@/features/spending/spendingView';
import type { TransactionType } from '@/features/spending/transactionContract';

interface OverviewFiguresProps {
  view: SpendingView;
  /** null: loading, failed, or an older backend. */
  review: SpendingReview | null;
  reviewLoading: boolean;
  /** Some accounts are hidden on the page. */
  someHidden: boolean;
  onOpen: (type: TransactionType) => void;
}

function difference(now: number, before: number, view: SpendingView): string {
  const previous = view.previous;
  const range = previous ? formatShortRange(previous.from, previous.to) : view.compareLabel;
  const other = previous && previous.from.slice(0, 4) !== view.period?.from.slice(0, 4) ? view.compareLabel : range;
  const diff = now - before;
  if (Math.abs(diff) < 0.5) return `Same as ${other}`;
  return `${formatMoney(Math.abs(diff), view.currency, { whole: true })} ${diff > 0 ? 'more' : 'less'} than ${other}`;
}

function holeText(hole: StatementHole): string {
  if (hole.kind === 'before_first') return `${hole.label}: nothing before ${formatShortDate(hole.to)}`;
  return `${hole.label}: no statement yet for ${formatRange(hole.from, hole.to)}`;
}

/** Earned, spent and saved, and where the income went. The figures open their transactions. */
export function OverviewFigures({ view, review, reviewLoading, someHidden, onOpen }: OverviewFiguresProps) {
  const { currency } = view;
  const money = (n: number) => formatMoney(n, currency, { whole: true });
  const earned = view.moneyIn?.total ?? 0;
  const saved = earned - view.spend;
  const missing = (review?.missingStatements ?? []).some((h) => !h.dormant);
  const blocked = noComparison(view, review);
  const who = someHidden ? 'they' : 'you';
  // Until it is known whether statements are missing, a comparison may be wrong.
  const compare = (now: number, before: number | null, otherwise: string): string => {
    if (view.mode === 'legacy') return formatMonthDelta(now, before, currency)?.text ?? otherwise;
    if (reviewLoading) return '\u00a0';
    return blocked === null && before !== null ? difference(now, before, view) : otherwise;
  };
  const spentNote = missing
    ? 'At least this much: statements are missing'
    : blocked === 'statements'
      ? 'Not compared: statements are missing before these dates'
      : blocked === 'rates'
        ? 'Not compared: some amounts have no exchange rate'
        : blocked === 'history'
          ? view.previous?.coverage === 'partial'
            ? 'Your history is too short for a fair comparison'
            : 'Nothing earlier to compare with yet'
          : 'Refunds already taken off';

  const figures = [
    {
      type: 'income' as const,
      label: 'Earned',
      value: earned,
      note: view.moneyIn?.count ? compare(earned, view.previousIncome, 'Pay, interest and other income') : 'None in this period',
      testId: 'income-total',
      noteId: 'income-delta',
    },
    { type: 'spending' as const, label: view.headlineLabel, value: view.spend, note: compare(view.spend, view.previousSpend, spentNote), testId: 'month-total', noteId: 'month-delta' },
    {
      type: 'all' as const,
      label: saved < 0 ? (someHidden ? 'Spent more than these accounts earned' : 'Spent more than you earned') : 'Saved',
      value: Math.abs(saved),
      note: [
        missing && saved >= 0 ? 'At most.' : '',
        someHidden ? 'Shown accounts only.' : '',
        saved < 0 ? 'It came from money you already had' : earned > 0 ? `${percent(saved, earned)} of what ${who} earned` : 'Earned minus spent',
      ]
        .filter(Boolean)
        .join(' '),
      testId: 'left-over',
      noteId: 'saved-note',
    },
  ];

  const split = splitIncome(earned, view.spend, review?.invested ?? 0);
  const parts = [
    { label: 'Spent', value: split.spent, color: 'var(--cp-data-1)' },
    { label: 'Invested', value: split.invested, color: 'var(--cp-data-2)' },
    // Without the review the invested part isn't known, so it can't be called kept.
    { label: review ? 'Kept in your accounts' : 'Not spent', value: split.kept, color: 'var(--cp-data-3)' },
  ].filter((part) => part.value > 0);

  const shares = percents(parts.map((part) => part.value));

  const notes: ReactNode[] = [];
  if (split.investedFromBefore >= 1) {
    notes.push(`You invested ${money(review?.invested ?? 0)} in total. ${money(split.investedFromBefore)} of it came from money you already had.`);
  }
  for (const c of view.converted) {
    if (c.spend > 0) notes.push(`${formatMoney(c.spend, c.currency, { whole: true })} spent in ${c.currency} is included, converted at each day's rate (${money(c.spendConverted)}).`);
  }
  const uncovered = otherHoles(review?.missingStatements ?? []);
  const holes = uncovered.filter((h) => !h.dormant);
  const unused = [...new Set(uncovered.filter((h) => h.dormant).map((h) => h.label))];
  if (unused.length > 0) notes.push(`Treated as no longer used, because nothing came in for a long time: ${unused.join(', ')}. Upload a statement if you still use ${unused.length === 1 ? 'it' : 'them'}.`);

  return (
    <section aria-label="Earned, spent and saved" className="relative min-w-0 rounded-cp-md border border-cp-border bg-cp-card">
      {/* Phone: earned and spent side by side, saved on its own line. */}
      <div className="grid grid-cols-2 overflow-hidden rounded-t-cp-md sm:grid-cols-3">
        {figures.map((figure, index) => (
          <button
            key={figure.testId}
            type="button"
            onClick={() => onOpen(figure.type)}
            title="See the transactions"
            className={`flex min-w-0 flex-col justify-start border-cp-border px-4 py-3.5 text-left transition-colors hover:bg-cp-canvas sm:px-5 sm:py-4 ${
              index === 2 ? 'col-span-2 border-t sm:col-span-1 sm:border-l sm:border-t-0' : index === 1 ? 'border-l' : ''
            }`}
          >
            <span className={`block text-[13px] text-cp-muted ${index === 2 ? 'pr-10' : ''}`}>{figure.label}</span>
            <span
              className="my-0.5 block max-w-full truncate text-[22px] font-medium leading-tight tracking-tight text-cp-text tabular-nums sm:text-[28px]"
              data-testid={figure.testId}
            >
              {formatMoney(figure.value, currency)}
            </span>
            <span className="block text-[13px] text-cp-muted" data-testid={figure.noteId}>
              {figure.note}
            </span>
          </button>
        ))}
      </div>
      <span className="absolute bottom-auto right-2 top-2 max-sm:hidden">
        <HideAmountsToggle variant="inline" tooltipAlign="end" />
      </span>
      {earned > 0 && parts.length > 0 ? (
        <div className="border-t border-cp-border px-4 py-3.5 sm:px-5" data-testid="income-split">
          <p className="m-0 text-[13px] text-cp-muted">
            Where the {money(earned)} {someHidden ? 'these accounts' : 'you'} earned went
          </p>
          <div
            role="img"
            aria-label={parts.map((part, i) => `${part.label} ${money(part.value)}, ${shares[i]}`).join('; ')}
            className="mt-2 flex h-3 gap-0.5 overflow-hidden rounded"
          >
            {parts.map((part) => (
              <span key={part.label} className="h-full min-w-[3px]" style={{ width: `${(part.value / earned) * 100}%`, background: part.color }} />
            ))}
          </div>
          <ul className="m-0 mt-2.5 flex list-none flex-wrap gap-x-6 gap-y-1 p-0 text-sm">
            {parts.map((part, i) => (
              <li key={part.label} className="inline-flex items-center gap-2 text-cp-muted">
                <i aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: part.color }} />
                <span>
                  {part.label} <span className="font-medium text-cp-text tabular-nums">{money(part.value)}</span> {shares[i]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {notes.length > 0 || holes.length > 0 ? (
        <div className="space-y-1 border-t border-cp-border px-4 py-3 text-[13px] text-cp-muted sm:px-5" data-testid="figure-notes">
          {notes.map((note, i) => (
            <p key={i} className="m-0">
              {note}
            </p>
          ))}
          {holes.length > 0 ? <p className="m-0">Not covered yet. {holes.map(holeText).join('; ')}.</p> : null}
        </div>
      ) : null}
    </section>
  );
}
