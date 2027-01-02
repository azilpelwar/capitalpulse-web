import { AppIcon } from '@/design/Icons';
import { DateRangeControl } from '@/features/spending/DateRangeControl';
import { useDropdown } from '@/features/spending/useDropdown';
import type { DateRange, PeriodSelection, SpendingPeriod } from '@/features/spending/periodContract';
import { localToday, monthSelection, selectedMonth, selectionTitle, shiftMonth } from '@/features/spending/spendingView';

interface PeriodPickerProps {
  selection: PeriodSelection;
  onChange: (selection: PeriodSelection) => void;
  period: DateRange | null;
  previous: SpendingPeriod['previous'];
  loading?: boolean;
  /** Where every date can be shown (the transaction list). */
  allDates?: { on: boolean; onPick: () => void };
}

/** One month at a time with arrows; any other range is behind the month's name. */
export function PeriodPicker({ selection, onChange, period, previous, loading = false, allDates }: PeriodPickerProps) {
  const { open, toggle, close, root, trigger, onKeyDown } = useDropdown();
  const today = localToday();
  const current = today.slice(0, 7);
  const month = selectedMonth(selection, today);
  // From another range the arrows step off its ends.
  const before = shiftMonth(month ?? period?.from.slice(0, 7) ?? current, -1);
  const after = month ? shiftMonth(month, 1) : (period?.to.slice(0, 7) ?? current);
  const everything = allDates?.on ?? false;
  // A phone has no room for two full dates and the arrows.
  const arrow = `${month ? 'inline-flex' : 'hidden sm:inline-flex'} ${
    'h-full w-9 shrink-0 items-center justify-center rounded-cp text-cp-muted transition-colors hover:text-cp-text disabled:cursor-not-allowed disabled:opacity-40'
  }`;

  return (
    <div ref={root} onKeyDown={onKeyDown} className="relative min-w-0" data-testid="period-picker">
      <div className="flex h-10 max-w-full items-center rounded-cp border border-cp-border bg-cp-card">
        {everything ? null : (
        <button type="button" aria-label="Previous month" className={arrow} onClick={() => onChange(monthSelection(before, today))}>
          <AppIcon name="chevronDown" size={14} color="currentColor" className="rotate-90" />
        </button>
        )}
        <button
          ref={trigger}
          type="button"
          aria-expanded={open}
          title="Pick other dates"
          onClick={toggle}
          className={`inline-flex h-full min-w-0 flex-1 items-center justify-center gap-1.5 text-[13px] font-medium text-cp-text hover:text-cp-accent ${everything ? 'px-3' : month ? 'px-1' : 'px-3 sm:px-1'}`}
        >
          <span className="truncate" data-testid="period-title">
            {everything ? 'All dates' : selectionTitle(selection, today)}
          </span>
          <AppIcon name="chevronDown" size={12} color="currentColor" className={open ? 'rotate-180' : ''} />
        </button>
        {everything ? null : (
        <button
          type="button"
          aria-label="Next month"
          className={arrow}
          disabled={after > current || (month === null && after === current && period?.to === today)}
          onClick={() => onChange(monthSelection(after, today))}
        >
          <AppIcon name="chevronDown" size={14} color="currentColor" className="-rotate-90" />
        </button>
        )}
      </div>
      {open ? (
        <div className="absolute right-0 top-full z-30 mt-2 w-80 max-w-[calc(100vw-2rem)]">
          <DateRangeControl
            selection={selection}
            onChange={(next) => {
              close();
              onChange(next);
            }}
            period={period}
            previous={previous}
            loading={loading}
            allDates={
              allDates && {
                on: allDates.on,
                onPick: () => {
                  close();
                  allDates.onPick();
                },
              }
            }
          />
        </div>
      ) : null}
    </div>
  );
}
