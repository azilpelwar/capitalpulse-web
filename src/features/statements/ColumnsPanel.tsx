import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { columnShapes, headerIsShareable } from '@/features/gmail/bankProfiles';
import { friendlyError } from '@/features/gmail/friendlyError';
import { csvToRows, readDateOrder, type CsvMapping, type DateOrder } from '@/features/gmail/statementCsv';
import { gmailService } from '@/services/gmail';
import type { PendingColumns } from './readFile';
import { formatRange, plural } from './wording';

const field =
  'rounded-cp border border-cp-border bg-cp-canvas px-2.5 py-2 text-sm text-cp-text focus:border-cp-accent focus:outline-none';

interface ColumnsPanelProps {
  fileName: string;
  pending: PendingColumns;
  onConfirm: (mapping: CsvMapping, bankName: string | null) => void;
}

/** A CSV in a format CapitalPulse hasn't seen: the user confirms which column is which. */
export function ColumnsPanel({ fileName, pending, onConfirm }: ColumnsPanelProps) {
  const [mapping, setMapping] = useState<CsvMapping>(pending.mapping);
  const [bankName, setBankName] = useState(pending.bankName ?? '');
  /** Day and month can be swapped in every date: nothing is assumed until the user says. */
  const [askDate, setAskDate] = useState(pending.dateUncertain);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const read = useMemo(() => csvToRows(pending.data, mapping), [pending.data, mapping]);
  const days = read.rows.map((r) => r.date).sort();
  const out = read.rows.filter((r) => r.direction === 'debit').length;
  const set = (patch: Partial<CsvMapping>) => setMapping((m) => ({ ...m, ...patch }));

  const suggest = async () => {
    setBusy(true);
    setError(null);
    try {
      const suggested = await gmailService.suggestCsvMapping(pending.header, columnShapes(pending.header.length, pending.data.slice(0, 50)));
      // The model never sees a date, so the order comes from the file's own dates.
      const dates = readDateOrder(pending.data.map((r) => r[suggested.date] ?? ''));
      setMapping({ ...suggested, dateOrder: dates.order });
      setAskDate(!dates.certain);
      setNote('Columns suggested. Check the count below.');
    } catch (e: unknown) {
      setError(friendlyError(e, "Couldn't work out the columns. Pick them yourself."));
    } finally {
      setBusy(false);
    }
  };

  const column = (label: string, value: number | null, onChange: (v: number | null) => void, optional = false) => (
    <label className="flex flex-col gap-1 text-xs text-cp-muted">
      {label}
      <select className={field} value={value ?? -1} onChange={(e) => onChange(Number(e.target.value) < 0 ? null : Number(e.target.value))}>
        {optional ? <option value={-1}>(none)</option> : null}
        {pending.header.map((h, i) => (
          <option key={i} value={i}>
            {h || `Column ${i + 1}`}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="mt-2 rounded-cp border border-cp-border bg-cp-canvas p-3" data-testid="columns-panel">
      <p className="text-sm text-cp-text">Which column is which in {fileName}?</p>
      <p className="mt-0.5 text-xs text-cp-muted">CapitalPulse hasn't seen this layout. It remembers your answer for the next file like it.</p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {column('Date column', mapping.date, (v) => set({ date: v ?? 0 }))}
        {column('Description column', mapping.description, (v) => set({ description: v ?? 0 }))}
        <label className="flex flex-col gap-1 text-xs text-cp-muted">
          Date format
          <select
            className={field}
            value={askDate ? '' : mapping.dateOrder}
            onChange={(e) => {
              if (!e.target.value) return;
              set({ dateOrder: e.target.value as DateOrder });
              setAskDate(false);
            }}
          >
            {askDate ? <option value="">Choose…</option> : null}
            <option value="YMD">Year-month-day</option>
            <option value="MDY">Month/day/year</option>
            <option value="DMY">Day/month/year</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-cp-muted">
          Amounts are in
          <select
            className={field}
            value={mapping.amount != null ? 'one' : 'two'}
            onChange={(e) =>
              set(
                e.target.value === 'one'
                  ? { amount: mapping.debit ?? 0, debit: null, credit: null }
                  : { amount: null, debit: mapping.amount ?? 0, credit: mapping.amount ?? 0 },
              )
            }
          >
            <option value="one">One column</option>
            <option value="two">Separate out / in columns</option>
          </select>
        </label>
        {mapping.amount != null ? (
          <>
            {column('Amount column', mapping.amount, (v) => set({ amount: v ?? 0 }))}
            <label className="flex flex-col gap-1 text-xs text-cp-muted">
              Spending shows as
              <select className={field} value={mapping.negativeIsSpend ? 'neg' : 'pos'} onChange={(e) => set({ negativeIsSpend: e.target.value === 'neg' })}>
                <option value="neg">Negative (-12.50)</option>
                <option value="pos">Positive (12.50)</option>
              </select>
            </label>
          </>
        ) : (
          <>
            {column('Money out column', mapping.debit, (v) => set({ debit: v }), true)}
            {column('Money in column', mapping.credit, (v) => set({ credit: v }), true)}
          </>
        )}
        <label className="flex flex-col gap-1 text-xs text-cp-muted">
          Bank or card
          <input className={field} value={bankName} maxLength={100} onChange={(e) => setBankName(e.target.value)} />
        </label>
      </div>
      {askDate ? (
        <p className="mt-3 text-sm text-cp-text" data-testid="date-question">
          The dates in this file can be read as month/day or day/month. Choose the date format this bank uses.
        </p>
      ) : null}
      <p className="mt-3 text-sm text-cp-text" data-testid="columns-summary">
        {plural(read.rows.length, 'transaction')}: {out} money out, {read.rows.length - out} money in.
        {!askDate && days.length > 0 ? ` ${formatRange(days[0]!, days[days.length - 1]!)}.` : ''}
        {read.skipped.length > 0 ? ` ${plural(read.skipped.length, 'row')} couldn't be read (check the date format and columns).` : ''}
      </p>
      {note ? <p className="mt-1 text-xs text-cp-muted">{note}</p> : null}
      {error ? (
        <p role="alert" className="mt-1 text-xs text-cp-loss">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" disabled={read.rows.length === 0 || askDate} onClick={() => onConfirm(mapping, bankName.trim() || null)}>
          Use these columns
        </Button>
        {headerIsShareable(pending.header) ? (
          <Button type="button" size="sm" variant="ghost" loading={busy} onClick={() => void suggest()}>
            Suggest columns
          </Button>
        ) : null}
      </div>
      {headerIsShareable(pending.header) ? (
        <p className="mt-2 text-xs text-cp-muted">Suggest columns sends only the column names and a label such as "date" or "money", never your transactions.</p>
      ) : null}
    </div>
  );
}
