import { useState } from 'react';
import { AppIcon } from '@/design/Icons';
import { DateRangeControl } from '@/features/spending/DateRangeControl';
import type { DateRange, PeriodSelection, SpendingPeriod } from '@/features/spending/periodContract';
import { localToday, monthSelection, selectedMonth, selectionTitle, shiftMonth } from '@/features/spending/spendingView';

interface PeriodPickerProps {
  selection: PeriodSelection;
  onChange: (selection: PeriodSelection) => void;
  period: DateRange | null;
  previous: SpendingPeriod['previous'];
  loading?: boolean;
}

/** One month at a time with arrows; any other range is behind the month's name. */
export function PeriodPicker({ selection, onChange, period, previous, loading = false }: PeriodPickerProps) {
  const [open, setOpen] = useState(false);
  const today = localToday();
  const current = today.slice(0, 7);
  const month = selectedMonth(selection, today);
  // From another range the arrows step off its ends.
  const before = shiftMonth(month ?? period?.from.slice(0, 7) ?? current, -1);
  const after = month ? shiftMonth(month, 1) : (period?.to.slice(0, 7) ?? current);
  const arrow =
    'inline-flex h-10 w-10 items-center justify-center rounded-cp text-cp-muted transition-colors hover:text-cp-text disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <div className="min-w-0 space-y-3" data-testid="period-picker">
      <div className="inline-flex max-w-full items-center rounded-cp border border-cp-border bg-cp-card">
        <button type="button" aria-label="Previous month" className={arrow} onClick={() => onChange(monthSelection(before, today))}>
          <AppIcon name="chevronDown" size={14} color="currentColor" className="rotate-90" />
        </button>
        <button
          type="button"
          aria-expanded={open}
          title="Pick other dates"
          onClick={() => setOpen((now) => !now)}
          className="inline-flex min-h-10 min-w-0 items-center gap-1.5 px-1 text-sm font-medium text-cp-text hover:text-cp-accent"
        >
          <span className="truncate" data-testid="period-title">
            {selectionTitle(selection, today)}
          </span>
          <AppIcon name="chevronDown" size={12} color="currentColor" className={open ? 'rotate-180' : ''} />
        </button>
        <button
          type="button"
          aria-label="Next month"
          className={arrow}
          disabled={after > current || (month === null && after === current && period?.to === today)}
          onClick={() => onChange(monthSelection(after, today))}
        >
          <AppIcon name="chevronDown" size={14} color="currentColor" className="-rotate-90" />
        </button>
      </div>
      {open ? (
        <DateRangeControl selection={selection} onChange={onChange} period={period} previous={previous} loading={loading} />
      ) : null}
    </div>
  );
}
