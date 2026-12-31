import { Fragment, useState, type ReactNode } from 'react';
import { AppIcon } from '@/design/Icons';
import { Pagination } from '@/design/Pagination';
import { Select } from '@/design/Select';
import type { CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import { TYPE_LABEL } from '@/features/spending/countsAs';
import { downloadTransactionsCsv } from '@/features/spending/exportTransactionsCsv';
import { formatMoney } from '@/features/spending/format';
import { formatDayHeading } from '@/features/spending/spendingView';
import { TransactionRow } from '@/features/spending/TransactionRow';
import { TRANSACTION_TYPES, type SpendingTransactionItem, type TransactionQuery } from '@/features/spending/transactionContract';
import { EXPORT_PAGE_SIZE, NO_FILTERS, type TransactionFilters } from '@/features/spending/transactionFilters';
import type { TransactionsState } from '@/features/spending/useTransactions';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { spendingTransactionsService } from '@/services/spendingTransactions';

interface TransactionsPanelProps {
  state: TransactionsState;
  /** What `state` was asked for. */
  query: TransactionQuery;
  filters: TransactionFilters;
  onFilters: (change: Partial<TransactionFilters>) => void;
  /** "December 2026" */
  periodTitle: string;
  categories: readonly string[];
  visuals: CategoryVisuals;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  details: (tx: SpendingTransactionItem) => ReactNode;
  /** The opened category's own figures. */
  categoryDetail: ReactNode;
}

const FIELD =
  'h-10 w-full min-w-0 rounded-cp border border-cp-border bg-cp-card pl-9 pr-3 text-sm text-cp-text placeholder:text-cp-muted focus:border-cp-accent focus:outline-none';

/** Every transaction: search, filters with counts, days, and the details of the one picked. */
export function TransactionsPanel({
  state,
  query,
  filters,
  onFilters,
  periodTitle,
  categories,
  visuals,
  selectedId,
  onSelect,
  details,
  categoryDetail,
}: TransactionsPanelProps) {
  const wide = useMediaQuery('(min-width: 1024px)');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const { data, loading, error, retry } = state;
  const rows = data?.transactions ?? [];
  const selected = rows.find((tx) => tx.id === selectedId) ?? null;
  const focus = filters.merchant?.label ?? filters.only?.label ?? null;
  const filtered = Boolean(filters.q || filters.category || focus || filters.type !== 'all');

  const exportAll = async () => {
    setExporting(true);
    setExportError(false);
    try {
      const all: SpendingTransactionItem[] = [];
      let total = Infinity;
      for (let page = 1; all.length < total; page += 1) {
        const part = await spendingTransactionsService.listTransactions({ ...query, page, pageSize: EXPORT_PAGE_SIZE });
        total = part.transactions.length === 0 ? 0 : part.total;
        all.push(...part.transactions);
      }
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
            // A search starts over every date: what is looked for is rarely in the month on screen.
            onChange={(event) => onFilters({ q: event.target.value, ...(filters.q === '' ? { allDates: true } : {}) })}
            placeholder="Search a name, amount or account"
            className={FIELD}
          />
        </label>
        <Select aria-label="Dates" value={filters.allDates ? 'all' : 'period'} onChange={(event) => onFilters({ allDates: event.target.value === 'all' })} className="w-full" wrapperClassName="w-full">
          <option value="period">{periodTitle}</option>
          <option value="all">All dates</option>
        </Select>
        <Select aria-label="Category" value={filters.category ?? ''} onChange={(event) => onFilters({ category: event.target.value || null })} className="w-full" wrapperClassName="w-full">
          <option value="">All categories</option>
          {categories.map((key) => (
            <option key={key} value={key}>
              {visuals.label(key)}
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
          {filtered ? (
            <button type="button" onClick={() => onFilters(NO_FILTERS)} className="min-h-10 font-medium text-cp-accent hover:underline">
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
        <section aria-label="Transactions" className="min-w-0 overflow-hidden rounded-cp-md border border-cp-border bg-cp-card">
          {categoryDetail}
          <div className="px-2 pb-3 sm:px-3">
            {rows.map((tx, index) => (
              <Fragment key={tx.id}>
                {rows[index - 1]?.date !== tx.date ? (
                  <h3 className="m-0 px-2 pb-1 pt-4 text-xs font-medium text-cp-muted" data-testid="day-heading">
                    {formatDayHeading(tx.date)}
                  </h3>
                ) : null}
                <TransactionRow tx={tx} visuals={visuals} selected={tx.id === selectedId} onOpen={() => onSelect(tx.id === selectedId ? null : tx.id)} />
                {/* On a phone the details open where the finger is. */}
                {!wide && selected?.id === tx.id ? (
                  <div className="mx-2 mb-3 mt-1 rounded-cp border border-cp-border p-4">{details(tx)}</div>
                ) : null}
              </Fragment>
            ))}
            {data && rows.length === 0 && !error ? (
              <p className="m-0 px-2 py-8 text-center text-sm text-cp-muted">
                {filtered ? 'No transactions match.' : 'No transactions in this period.'}
                {!filters.allDates ? (
                  <>
                    {' '}
                    <button type="button" onClick={() => onFilters({ allDates: true })} className="min-h-10 font-medium text-cp-accent hover:underline">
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
          <aside className="min-w-0 rounded-cp-md border border-cp-border bg-cp-card p-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
            {details(selected)}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
