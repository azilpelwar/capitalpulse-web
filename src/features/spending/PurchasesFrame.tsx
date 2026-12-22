import { useId, useMemo, type ReactNode } from 'react';
import { AppIcon } from '@/design/Icons';
import { CategoryVisualsContext, type CategoryVisuals } from '@/features/spending/categoryVisualsContext';
import type { InstitutionLogoLookup } from '@/features/connections/useInstitutionLogos';
import { PurchaseListContext } from '@/features/spending/purchaseListContext';
import type { PurchaseFocus, PurchaseListState } from '@/features/spending/usePurchaseList';

interface PurchasesFrameProps {
  /** Search, paging and the matching rows (`usePurchaseList`). */
  list: PurchaseListState;
  currency: string;
  /** Number of purchases before any filter. */
  total: number;
  visuals: CategoryVisuals;
  /** Categories the filter offers. */
  categories: readonly string[];
  category: string | null;
  onCategoryChange: (category: string | null) => void;
  focus: PurchaseFocus | null;
  onClearFocus: () => void;
  /** Names the range ("Dec 1 – Dec 21, 2026"). */
  rangeLabel: string | null;
  /** Says why the list is not every purchase of the range, when it is not. */
  partialNote: string | null;
  /** Bank and card issuer logos for the rows' card labels. */
  institutionLogo?: InstitutionLogoLookup;
  /** The row list and anything that belongs with it (notes, category tools). */
  children: ReactNode;
}

const chipClass =
  'inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-cp border border-cp-border bg-cp-accent-soft px-3 text-[13px] font-medium text-cp-accent';

/**
 * Frame of the purchase list: search, category filter, the active filters,
 * and paging. The rows themselves are the children (the existing
 * `RecentTransactions`, which keeps the category editing).
 */
export function PurchasesFrame({
  list,
  currency,
  total,
  visuals,
  categories,
  category,
  onCategoryChange,
  focus,
  onClearFocus,
  rangeLabel,
  partialNote,
  institutionLogo,
  children,
}: PurchasesFrameProps) {
  const searchId = useId();
  const categoryId = useId();
  const filtered = list.search.trim() !== '' || category !== null || focus !== null;
  const matching = list.matching.length;
  const emptyText =
    total === 0
      ? 'No purchases in this period.'
      : focus?.kind === 'transactions'
        ? 'Those charges are not in this period. Pick a wider range to see them.'
        : 'No purchases match. Change the search or clear the filters.';
  const context = useMemo(
    () => ({ currency, dayTotals: list.dayTotals, emptyText, institutionLogo }),
    [currency, list.dayTotals, emptyText, institutionLogo],
  );
  const fieldClass =
    'min-h-10 min-w-0 rounded-cp border border-cp-border bg-cp-canvas px-3 text-sm text-cp-text focus:border-cp-accent focus:outline-none';

  return (
    <section
      id="spending-purchases"
      aria-labelledby="purchases-title"
      data-testid="purchases"
      className="min-w-0 scroll-mt-20 rounded-cp-md border border-cp-border bg-cp-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-cp-border px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <h2 id="purchases-title" className="m-0 text-base font-medium tracking-tight text-cp-text">
            Purchases
          </h2>
          <p className="m-0 mt-0.5 text-[13px] text-cp-muted" data-testid="purchases-count" aria-live="polite">
            {filtered ? `${matching} of ${total}` : total} {total === 1 ? 'purchase' : 'purchases'}
            {rangeLabel ? ` · ${rangeLabel}` : ''}
          </p>
        </div>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1 basis-40 sm:flex-none sm:basis-auto">
            <label htmlFor={searchId} className="sr-only">
              Search purchases
            </label>
            <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cp-muted">
              <AppIcon name="search" size={14} color="currentColor" />
            </span>
            <input
              id={searchId}
              type="search"
              value={list.search}
              onChange={(e) => list.setSearch(e.target.value)}
              placeholder="Search merchant or card"
              className={`${fieldClass} w-full pl-8 sm:w-56`}
            />
          </div>
          <label htmlFor={categoryId} className="sr-only">
            Filter by category
          </label>
          <select
            id={categoryId}
            value={category ?? ''}
            onChange={(e) => onCategoryChange(e.target.value === '' ? null : e.target.value)}
            className={`${fieldClass} max-w-full flex-1 basis-40 pr-8 sm:flex-none sm:basis-auto`}
          >
            <option value="">All categories</option>
            {categories.map((key) => (
              <option key={key} value={key}>
                {visuals.label(key)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {category !== null || focus !== null ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-cp-border px-4 py-2.5 sm:px-5" aria-label="Active filters">
          {category !== null ? (
            <button type="button" onClick={() => onCategoryChange(null)} className={chipClass}>
              <span className="truncate">{visuals.label(category)}</span>
              <AppIcon name="close" size={13} color="currentColor" />
              <span className="sr-only">Clear category filter</span>
            </button>
          ) : null}
          {focus !== null ? (
            <button type="button" onClick={onClearFocus} className={chipClass}>
              <span className="truncate">{focus.label}</span>
              <AppIcon name="close" size={13} color="currentColor" />
              <span className="sr-only">Clear this filter</span>
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="px-4 pb-2 pt-5 sm:px-5">
        <CategoryVisualsContext.Provider value={visuals}>
          <PurchaseListContext.Provider value={context}>{children}</PurchaseListContext.Provider>
        </CategoryVisualsContext.Provider>
      </div>

      {list.hasMore || partialNote ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-cp-border px-4 py-2 text-[13px] text-cp-muted sm:px-5">
          <span className="flex min-w-0 flex-col gap-0.5 py-2">
            {/* A count, not a sentence: no full stop. */}
            {list.hasMore ? (
              <span data-testid="purchases-shown">
                Showing {list.rows.length} of {matching}
              </span>
            ) : null}
            {partialNote ? <span>{partialNote}</span> : null}
          </span>
          {list.hasMore ? (
            <button
              type="button"
              onClick={list.showMore}
              className="min-h-10 rounded-md bg-transparent px-1 font-medium text-cp-accent hover:underline"
            >
              Show more
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
