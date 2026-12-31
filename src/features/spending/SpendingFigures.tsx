import { HideAmountsToggle } from '@/design/HideAmountsToggle';
import { formatMoney, formatMonthDelta } from '@/features/spending/format';
import { formatShortRange, type SpendingView } from '@/features/spending/spendingView';
import type { TransactionType } from '@/features/spending/transactionContract';

/** Change against the period before, in words. */
function comparison(view: SpendingView): string {
  const { currency, previous, previousSpend } = view;
  if (view.mode === 'legacy') return formatMonthDelta(view.spend, previousSpend, currency)?.text ?? '';
  if (!previous || previous.coverage === 'none' || previousSpend === null) return 'Nothing earlier to compare with yet';
  const range = formatShortRange(previous.from, previous.to);
  if (previous.coverage === 'partial') return `Your history covers only part of ${range}, so there is no fair comparison yet`;
  const diff = view.spend - previousSpend;
  if (Math.abs(diff) < 0.5) return `Same as ${range}`;
  return `${formatMoney(Math.abs(diff), currency, { whole: true })} ${diff > 0 ? 'more' : 'less'} than ${range}`;
}

/** Spent, income and what is left: the three figures the page leads with. Each opens its transactions. */
export function SpendingFigures({ view, onOpen }: { view: SpendingView; onOpen: (type: TransactionType) => void }) {
  const income = view.moneyIn?.total ?? 0;
  const figures = [
    { type: 'spending' as const, label: view.headlineLabel, value: view.spend, note: comparison(view), testId: 'month-total', noteId: 'month-delta' },
    {
      type: 'income' as const,
      label: 'Income',
      value: income,
      note: view.moneyIn?.count
        ? `${view.moneyIn.count} ${view.moneyIn.count === 1 ? 'deposit' : 'deposits'} of pay, interest and other earnings`
        : 'None in this period',
      testId: 'income-total',
    },
    { type: 'all' as const, label: 'Left over', value: income - view.spend, note: 'Income minus what you spent', testId: 'left-over' },
  ];
  return (
    <section aria-label="Key figures" className="relative min-w-0 rounded-cp-md border border-cp-border bg-cp-card">
      {/* Phone: what was spent on its own line, the other two side by side. */}
      <div className="grid grid-cols-2 overflow-hidden rounded-cp-md sm:grid-cols-3">
        {figures.map((figure, index) => (
          <button
            key={figure.label}
            type="button"
            onClick={() => onOpen(figure.type)}
            title="See the transactions"
            className={`min-w-0 border-cp-border px-4 py-3.5 text-left transition-colors hover:bg-cp-canvas sm:px-5 sm:py-4 ${
              index === 0 ? 'col-span-2 border-b sm:col-span-1 sm:border-b-0' : index === 2 ? 'border-l' : 'sm:border-l'
            }`}
          >
            <span className="block text-[13px] text-cp-muted">{figure.label}</span>
            <span className="my-0.5 block truncate text-[22px] sm:text-[28px] font-medium leading-tight tracking-tight text-cp-text tabular-nums" data-testid={figure.testId}>
              {formatMoney(figure.value, view.currency)}
            </span>
            <span className="block text-[13px] text-cp-muted" data-testid={figure.noteId}>
              {figure.note}
            </span>
          </button>
        ))}
      </div>
      <span className="absolute right-2 top-2">
        <HideAmountsToggle variant="inline" tooltipAlign="end" />
      </span>
    </section>
  );
}
