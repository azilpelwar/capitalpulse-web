import { useId, useState, type FormEvent } from 'react';
import type { DateRange, PeriodPreset, PeriodSelection, SpendingPeriod } from '@/features/spending/periodContract';
import { PRESET_LABELS, daysBetween, formatRange, isIsoDay, lastYearSelection, localToday } from '@/features/spending/spendingView';

const MAX_DAYS = 731;

/** The API has no preset for it: it is asked for by its dates. */
const LAST_YEAR = 'last_year';
type Option = PeriodPreset | typeof LAST_YEAR;

const OPTIONS: { value: Option; label: string }[] = [
  ...(Object.keys(PRESET_LABELS) as (keyof typeof PRESET_LABELS)[]).map((value) => ({
    value,
    label: PRESET_LABELS[value],
  })),
  { value: LAST_YEAR, label: 'Last year' },
  { value: 'custom', label: 'Custom' },
];

interface DateRangeControlProps {
  selection: PeriodSelection;
  onChange: (selection: PeriodSelection) => void;
  /** The range the data on screen covers (from the API). */
  period: DateRange | null;
  previous: SpendingPeriod['previous'];
  loading?: boolean;
}

function validate(from: string, to: string): string | null {
  if (!isIsoDay(from) || !isIsoDay(to)) return 'Pick both dates.';
  if (from > to) return 'The start date is after the end date.';
  if (daysBetween(from, to) > MAX_DAYS) return 'Pick a range of two years or less.';
  return null;
}

/**
 * Date range: presets (buttons that wrap on a phone) plus a custom range with two native date fields (the
 * phone's own date picker). The page compares every range with the period
 * just before it; the dates of both are spelled out under the control.
 */
export function DateRangeControl({ selection, onChange, period, previous, loading = false }: DateRangeControlProps) {
  const [editing, setEditing] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fromId = useId();
  const toId = useId();
  const errorId = useId();
  const today = localToday();

  const lastYear = lastYearSelection(today);
  const onLastYear = selection.preset === 'custom' && selection.from === lastYear.from && selection.to === lastYear.to;

  const pick = (preset: Option) => {
    setError(null);
    if (preset === LAST_YEAR) {
      setEditing(false);
      onChange(lastYear);
      return;
    }
    if (preset !== 'custom') {
      setEditing(false);
      onChange({ preset });
      return;
    }
    // Start the custom range from what is on screen.
    setFrom(selection.preset === 'custom' ? selection.from : (period?.from ?? today));
    setTo(selection.preset === 'custom' ? selection.to : (period?.to ?? today));
    setEditing(true);
  };

  const apply = (event: FormEvent) => {
    event.preventDefault();
    const problem = validate(from, to);
    setError(problem);
    if (problem) return;
    setEditing(false);
    onChange({ preset: 'custom', from, to });
  };

  const fieldClass =
    'min-h-10 w-full min-w-0 rounded-cp border border-cp-border bg-cp-canvas px-3 text-sm text-cp-text focus:border-cp-accent focus:outline-none';

  return (
    <section
      aria-label="Date range"
      className="min-w-0 rounded-cp-md border border-cp-border bg-cp-card px-3 py-3 sm:px-4"
      data-testid="date-range"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="Period" className="flex min-w-0 flex-wrap gap-1.5">
          {OPTIONS.map((option) => {
            const on = (editing ? 'custom' : onLastYear ? LAST_YEAR : selection.preset) === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={on}
                data-preset={option.value}
                onClick={() => pick(option.value)}
                className={`min-h-10 whitespace-nowrap rounded-cp border px-3 text-[13px] font-medium transition-colors duration-150 ${
                  on
                    ? 'border-transparent bg-cp-accent-soft text-cp-accent'
                    : 'border-cp-border bg-transparent text-cp-muted hover:text-cp-text'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <p className="m-0 min-w-0 text-[13px] text-cp-muted" aria-live="polite" data-testid="date-range-summary">
          {period ? (
            <>
              <span className="text-cp-text">{formatRange(period.from, period.to)}</span>
              {previous && previous.coverage !== 'none' ? (
                <> · compared with {formatRange(previous.from, previous.to)}</>
              ) : null}
            </>
          ) : null}
          {loading ? <span className="ml-2">Loading…</span> : null}
        </p>
      </div>

      {editing ? (
        <form noValidate onSubmit={apply} className="mt-3 flex flex-wrap items-end gap-3" aria-label="Custom date range">
          <div className="min-w-[8.5rem] flex-1 sm:flex-none">
            <label htmlFor={fromId} className="mb-1 block text-xs font-medium text-cp-muted">
              From
            </label>
            <input
              id={fromId}
              type="date"
              value={from}
              max={to || today}
              onChange={(e) => setFrom(e.target.value)}
              aria-describedby={error ? errorId : undefined}
              className={fieldClass}
            />
          </div>
          <div className="min-w-[8.5rem] flex-1 sm:flex-none">
            <label htmlFor={toId} className="mb-1 block text-xs font-medium text-cp-muted">
              To
            </label>
            <input
              id={toId}
              type="date"
              value={to}
              min={from || undefined}
              max={today}
              onChange={(e) => setTo(e.target.value)}
              aria-describedby={error ? errorId : undefined}
              className={fieldClass}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="min-h-10 rounded-cp bg-cp-accent px-4 text-sm font-medium text-white hover:opacity-90"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setError(null);
              }}
              className="min-h-10 rounded-cp border border-cp-border bg-transparent px-4 text-sm font-medium text-cp-text hover:bg-cp-canvas"
            >
              Cancel
            </button>
          </div>
          {error ? (
            <p id={errorId} role="alert" className="m-0 w-full text-[13px] text-cp-loss">
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
    </section>
  );
}
