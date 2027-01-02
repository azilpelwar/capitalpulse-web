import { Fragment, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { AppIcon } from '@/design/Icons';
import { Pagination } from '@/design/Pagination';
import { Select } from '@/design/Select';
import { BulkBar } from '@/features/spending/BulkBar';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import type { CustomCategory } from '@/features/spending/contract';
import { TYPE_LABEL } from '@/features/spending/countsAs';
import { downloadTransactionsCsv } from '@/features/spending/exportTransactionsCsv';
import { formatMoney, formatShortDate } from '@/features/spending/format';
import { formatDayHeading } from '@/features/spending/spendingView';
import { TransactionRow } from '@/features/spending/TransactionRow';
import { MAX_BULK, TRANSACTION_TYPES, type BulkRequest, type SpendingTransactionItem, type TransactionQuery } from '@/features/spending/transactionContract';
import { clearChange, sameList, searchChange, SORT_OPTIONS, type TransactionFilters } from '@/features/spending/transactionFilters';
import type { TransactionsState } from '@/features/spending/useTransactions';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { spendingTransactionsService } from '@/services/spendingTransactions';

interface TransactionsPanelProps {
  state: TransactionsState;
  /** What `state` was asked for. */
  query: TransactionQuery;
  filters: TransactionFilters;
  onFilters: (change: Partial<TransactionFilters>) => void;
  categories: readonly string[];
  visuals: CategoryVisuals;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  details: (tx: SpendingTransactionItem) => ReactNode;
  /** The opened category's own figures. */
  categoryDetail: ReactNode;
  customCategories: readonly CustomCategory[];
  onChangeMany: (picked: readonly SpendingTransactionItem[], change: Omit<BulkRequest, 'ids'>) => Promise<void>;
  onCreateCategory: (label: string) => Promise<CustomCategory>;
  /** What the last change did, with its undo. */
  changed: ReactNode;
}

const FIELD =
  'h-10 w-full min-w-0 rounded-cp border border-cp-border bg-cp-card pl-9 pr-3 text-sm text-cp-text placeholder:text-cp-muted focus:border-cp-accent focus:outline-none';

/** Every transaction: search, filters with counts, days, and the details of the one picked. */
export function TransactionsPanel({
  state,
  query,
  filters,
  onFilters,
  categories,
  visuals,
  selectedId,
  onSelect,
  details,
  categoryDetail,
  customCategories,
  onChangeMany,
  onCreateCategory,
  changed,
}: TransactionsPanelProps) {
  const wide = useMediaQuery('(min-width: 1024px)');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const { data, loading, error, retry } = state;
  const listed = data?.transactions ?? [];

  // The opened one stays where it is after a change, also when it no longer fits the filters.
  const [open, setOpen] = useState<{ tx: SpendingTransactionItem; index: number } | null>(null);
  const at = listed.findIndex((tx) => tx.id === selectedId);
  const fresh = at >= 0 ? listed[at] : undefined;
  if (selectedId === null ? open !== null : fresh !== undefined && (open?.tx !== fresh || open.index !== at)) {
    setOpen(fresh && selectedId !== null ? { tx: fresh, index: at } : null);
  }
  const kept = selectedId !== null && !fresh && data && open?.tx.id === selectedId ? open : null;
  const rows = kept ? [...listed.slice(0, kept.index), kept.tx, ...listed.slice(kept.index)] : listed;
  const selected = rows.find((tx) => tx.id === selectedId) ?? null;

  // Rows above it may come or go when the list is read again: keep it under the eye.
  const section = useRef<HTMLElement>(null);
  const place = useRef<{ id: string; top: number } | null>(null);
  useLayoutEffect(() => {
    const row = selectedId ? section.current?.querySelector(`[data-row="${CSS.escape(selectedId)}"]`) : null;
    const top = row ? row.getBoundingClientRect().top + window.scrollY : 0;
    if (row && selectedId && place.current?.id === selectedId && Math.abs(top - place.current.top) > 1) window.scrollBy(0, top - place.current.top);
    place.current = row && selectedId ? { id: selectedId, top } : null;
  }, [data, selectedId]);

  const [picked, setPicked] = useState<ReadonlyMap<string, SpendingTransactionItem>>(new Map());
  const [pickedFrom, setPickedFrom] = useState(filters);
  // Another list: what was picked is out of sight, so it is let go.
  if (pickedFrom !== filters) {
    if (!sameList(pickedFrom, filters)) setPicked(new Map());
    setPickedFrom(filters);
  }
  /** On a phone the checkboxes show once asked for. */
  const [picking, setPicking] = useState(false);
  const [gathering, setGathering] = useState(false);
  const [pickError, setPickError] = useState(false);
  const onPage = listed.filter((tx) => picked.has(tx.id)).length;
  const wholePage = listed.length > 0 && onPage === listed.length;
  const pick = (txs: readonly SpendingTransactionItem[], on: boolean) => {
    const next = new Map(picked);
    for (const tx of txs) {
      if (on) next.set(tx.id, tx);
      else next.delete(tx.id);
    }
    setPicked(next);
  };
  const clearPicked = () => {
    setPicked(new Map());
    setPicking(false);
  };
  const pickEvery = async () => {
    setGathering(true);
    setPickError(false);
    try {
      const every = await spendingTransactionsService.listEvery(query);
      setPicked(new Map(every.map((tx) => [tx.id, tx])));
    } catch {
      setPickError(true);
    } finally {
      setGathering(false);
    }
  };
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || selectedId === null) return;
    const row = section.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(selectedId)}"] [data-testid="transaction-row"]`);
    onSelect(null);
    row?.focus();
  };
  const boxes = picking || picked.size > 0 ? 'flex' : 'hidden sm:flex';
  const byDate = filters.sort === 'date';
  const focus = filters.merchant?.label ?? filters.only?.label ?? null;
  const filtered = Boolean(filters.q || filters.category || focus || filters.type !== 'all');

  const exportAll = async () => {
    setExporting(true);
    setExportError(false);
    try {
      const all = await spendingTransactionsService.listEvery(query);
      downloadTransactionsCsv(all, visuals.label, data?.currency ?? '');
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div id="spending-transactions" className="min-w-0 scroll-mt-20 space-y-4" data-testid="transactions">
      <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-[minmax(0,2fr)_1fr_1fr]">
        <label className="relative block min-w-0 col-span-2 lg:col-span-1">
          <span className="sr-only">Search transactions</span>
          <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cp-muted">
            <AppIcon name="search" size={15} color="currentColor" />
          </span>
          <input
            type="search"
            value={filters.q}
            onChange={(event) => onFilters(searchChange(filters, event.target.value))}
            placeholder="Search a name, amount or account"
            className={FIELD}
          />
        </label>
        <Select aria-label="Category" value={filters.category ?? ''} onChange={(event) => onFilters({ category: event.target.value || null })} className="w-full md:h-10" wrapperClassName="w-full">
          <option value="">All categories</option>
          {categories.map((key) => (
            <option key={key} value={key}>
              {visuals.label(key)}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Sort by"
          value={`${filters.sort} ${filters.direction}`}
          onChange={(event) => {
            const option = SORT_OPTIONS.find((o) => `${o.sort} ${o.direction}` === event.target.value);
            if (option) onFilters({ sort: option.sort, direction: option.direction });
          }}
          className="w-full md:h-10"
          wrapperClassName="w-full"
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.label} value={`${o.sort} ${o.direction}`}>
              {o.label}
            </option>
          ))}
        </Select>
      </div>

      <div role="group" aria-label="Show" className="-mx-4 flex min-w-0 gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {TRANSACTION_TYPES.map((type) => {
          const on = filters.type === type;
          return (
            <button
              key={type}
              type="button"
              aria-pressed={on}
              onClick={() => onFilters({ type })}
              className={`min-h-10 shrink-0 whitespace-nowrap rounded-cp border px-3 text-[13px] font-medium transition-colors ${
                on ? 'border-cp-accent bg-cp-accent-soft text-cp-accent' : 'border-cp-border bg-cp-card text-cp-text hover:border-cp-border-strong'
              }`}
            >
              {TYPE_LABEL[type]}
              {data ? <span className="ml-1.5 font-normal tabular-nums text-cp-muted">{data.counts[type].toLocaleString()}</span> : null}
            </button>
          );
        })}
      </div>

      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px] text-cp-muted">
        <p className="m-0" aria-live="polite" data-testid="transactions-note">
          {focus ? <span className="font-medium text-cp-text">{focus}: </span> : null}
          {data ? (
            <>
              {data.total.toLocaleString()} {data.total === 1 ? 'transaction' : 'transactions'} · spending{' '}
              {formatMoney(data.totals.spending, data.currency)} · income {formatMoney(data.totals.income, data.currency)}
              {data.unconverted > 0 ? ` · ${data.unconverted} with no exchange rate, not in these totals` : ''}
            </>
          ) : null}
          {loading ? ' Loading…' : ''}
        </p>
        <span className="flex flex-wrap gap-x-4">
          {data && data.total > 0 ? (
            <button
              type="button"
              aria-pressed={picking || picked.size > 0}
              onClick={() => (picking || picked.size > 0 ? clearPicked() : setPicking(true))}
              className="min-h-10 font-medium text-cp-accent hover:underline sm:hidden"
            >
              {picking || picked.size > 0 ? 'Done' : 'Select'}
            </button>
          ) : null}
          {filtered ? (
            <button type="button" onClick={() => onFilters(clearChange(filters))} className="min-h-10 font-medium text-cp-accent hover:underline">
              Clear filters
            </button>
          ) : null}
          <button
            type="button"
            disabled={exporting || !data || data.total === 0}
            onClick={() => void exportAll()}
            className="min-h-10 font-medium text-cp-accent hover:underline disabled:opacity-50"
          >
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        </span>
      </div>
      {exportError ? (
        <p role="alert" className="m-0 text-sm text-cp-loss">
          Couldn&apos;t export the list. Try again.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="m-0 text-sm text-cp-loss">
          {error}{' '}
          <button type="button" onClick={retry} className="min-h-10 font-medium text-cp-accent hover:underline">
            Try again
          </button>
        </p>
      ) : null}

      <div className={`grid min-w-0 gap-5 ${wide && selected ? 'lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start' : ''}`}>
        <section ref={section} aria-label="Transactions" className="min-w-0 [overflow-anchor:none] overflow-hidden rounded-cp-md border border-cp-border bg-cp-card">
          {categoryDetail}
          {listed.length > 0 ? (
            <div className={`${boxes} min-h-11 flex-wrap items-center gap-x-3 border-b border-cp-border px-2 text-[13px] text-cp-muted sm:px-3`} data-testid="pick-all">
              <label className="flex min-h-10 cursor-pointer items-center">
                <span className="flex w-9 justify-center">
                  <input
                    type="checkbox"
                    checked={wholePage}
                    ref={(box) => {
                      if (box) box.indeterminate = onPage > 0 && !wholePage;
                    }}
                    onChange={(event) => pick(listed, event.target.checked)}
                    className="h-4 w-4 cursor-pointer"
                  />
                </span>
                {data && data.total > listed.length ? 'Select this page' : 'Select all'}
              </label>
              {data && wholePage && picked.size < data.total ? (
                data.total <= MAX_BULK ? (
                  <button type="button" disabled={gathering} onClick={() => void pickEvery()} className="min-h-10 font-medium text-cp-accent hover:underline disabled:opacity-50">
                    {gathering ? 'Selecting…' : `Select all ${data.total.toLocaleString()} in this list`}
                  </button>
                ) : (
                  <span>Narrow the list to {MAX_BULK.toLocaleString()} or fewer to select it all.</span>
                )
              ) : null}
              {pickError ? (
                <span role="alert" className="text-cp-loss">
                  Couldn&apos;t select them all. Try again.
                </span>
              ) : null}
            </div>
          ) : null}
          <div className="px-2 pb-3 sm:px-3">
            {rows.map((tx, index) => (
              <Fragment key={tx.id}>
                {byDate && rows[index - 1]?.date !== tx.date ? (
                  <h3 className="m-0 px-2 pb-1 pt-4 text-xs font-medium text-cp-muted" data-testid="day-heading">
                    {formatDayHeading(tx.date)}
                  </h3>
                ) : null}
                <div data-row={tx.id}>
                  <TransactionRow
                    tx={tx}
                    visuals={visuals}
                    selected={tx.id === selectedId}
                    day={byDate ? undefined : formatShortDate(tx.date)}
                    onOpen={() => onSelect(tx.id === selectedId ? null : tx.id)}
                    pick={{ checked: picked.has(tx.id), onChange: (on) => pick([tx], on), className: boxes }}
                  />
                </div>
                {/* On a phone the details open where the finger is. */}
                {!wide && selected?.id === tx.id ? (
                  <div onKeyDown={closeOnEscape} className="mx-2 mb-3 mt-1 rounded-cp border border-cp-border p-4">{details(tx)}</div>
                ) : null}
              </Fragment>
            ))}
            {data && rows.length === 0 && !error ? (
              <p className="m-0 px-2 py-8 text-center text-sm text-cp-muted">
                {filtered ? 'No transactions match.' : 'No transactions in this period.'}
                {!filters.allDates ? (
                  <>
                    {' '}
                    <button type="button" onClick={() => onFilters({ allDates: true, widened: false })} className="min-h-10 font-medium text-cp-accent hover:underline">
                      Look in all dates
                    </button>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
          {data && data.total > data.pageSize ? (
            <Pagination
              label="Transactions"
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onPageChange={(page) => {
                onFilters({ page });
                document.getElementById('spending-transactions')?.scrollIntoView?.({ block: 'start' });
              }}
              className="border-t border-cp-border px-4 py-3 sm:px-5"
            />
          ) : null}
        </section>
        {wide && selected ? (
          <aside onKeyDown={closeOnEscape} className="min-w-0 rounded-cp-md border border-cp-border bg-cp-card p-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
            {details(selected)}
          </aside>
        ) : null}
      </div>
      {picked.size > 0 ? (
        <BulkBar
          picked={[...picked.values()]}
          custom={customCategories}
          onApply={async (txs, change) => {
            await onChangeMany(txs, change);
            clearPicked();
          }}
          onCreateCategory={onCreateCategory}
          onClear={clearPicked}
        />
      ) : (
        changed
      )}
    </div>
  );
}
