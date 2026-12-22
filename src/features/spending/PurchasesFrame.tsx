import { useId, useMemo, useState, type ReactNode } from 'react';
import { AppIcon } from '@/design/Icons';
import { Logo } from '@/design/Logo';
import { Pagination } from '@/design/Pagination';
import { formatMoney } from '@/features/spending/format';
import { LARGE_PURCHASE, PURCHASE_PAGE_SIZES } from '@/features/spending/usePurchaseList';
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
  /** Cards and accounts with spend in the range, largest first. More than one: a chip each. */
  cards?: readonly { cardId: string; label: string; total: number }[];
  /** Download what is listed (every matching row, not only this page). */
  onExport?: () => void;
  /** Shown above the rows: the opened category. */
  detail?: ReactNode;
  /** The row list and anything that belongs with it (notes, category tools). */
  children: ReactNode;
}

/** Card chips shown before "+N more". */
const CARD_CHIPS = 4;

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex min-h-10 max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] font-medium transition-colors md:min-h-8 ${
        on
          ? 'border-cp-accent bg-cp-accent-soft text-cp-accent'
          : 'border-cp-border bg-transparent text-cp-muted hover:border-cp-border-strong hover:text-cp-text'
      }`}
    >
      {children}
    </button>
  );
}

const chipClass =
  'inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-cp border border-cp-border bg-cp-accent-soft px-3 text-[13px] font-medium text-cp-accent';

/**
 * Frame of the purchase list: search, category filter, card / pending /
 * larger-purchase chips, the active filters, the opened category, and pages. The rows themselves are the children (the existing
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
  cards = [],
  onExport,
  detail,
  children,
}: PurchasesFrameProps) {
  const [allCards, setAllCards] = useState(false);
  const searchId = useId();
  const categoryId = useId();
  const filtered =
    list.search.trim() !== '' || category !== null || focus !== null || list.card !== null || list.pendingOnly || list.largeOnly;
  // The picked card stays in sight although it is past the first few.
  const cardChips = allCards ? cards : cards.filter((card, index) => index < CARD_CHIPS || card.cardId === list.card);
  const moreCards = cards.length - cardChips.length;
  const showChips = cards.length > 1 || list.pendingCount > 0 || list.largeCount > 0;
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
            Latest purchases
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
          {onExport ? (
            <button
              type="button"
              onClick={onExport}
              disabled={matching === 0}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-cp border border-cp-border bg-transparent px-3 text-[13px] font-medium text-cp-text hover:border-cp-border-strong disabled:opacity-50"
            >
              <AppIcon name="download" size={14} color="currentColor" />
              Export CSV
            </button>
          ) : null}
        </div>
      </div>

      {showChips ? (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-cp-border px-4 py-2.5 sm:px-5" role="group" aria-label="Narrow the purchases" data-testid="purchase-chips">
          {cards.length > 1 ? (
            <>
              <Chip on={list.card === null} onClick={() => list.setCard(null)}>
                All cards
              </Chip>
              {cardChips.map((card) => (
                <Chip key={card.cardId} on={list.card === card.cardId} onClick={() => list.setCard(list.card === card.cardId ? null : card.cardId)}>
                  <Logo src={institutionLogo?.(card.label)} name={card.label} size="xs" />
                  <span className="truncate">{card.label}</span>
                  <span className="shrink-0 font-normal tabular-nums opacity-80">{formatMoney(card.total, currency, { whole: true })}</span>
                </Chip>
              ))}
              {moreCards > 0 || allCards ? (
                cards.length > CARD_CHIPS ? (
                  <button
                    type="button"
                    aria-expanded={allCards}
                    onClick={() => setAllCards((open) => !open)}
                    className="inline-flex min-h-10 items-center whitespace-nowrap rounded-full border border-dashed border-cp-border-strong bg-transparent px-3 text-[13px] font-medium text-cp-accent hover:bg-cp-canvas md:min-h-8"
                  >
                    {allCards ? 'Show fewer' : `+${moreCards} more ${moreCards === 1 ? 'card' : 'cards'}`}
                  </button>
                ) : null
              ) : null}
            </>
          ) : null}
          {list.pendingCount > 0 ? (
            <Chip on={list.pendingOnly} onClick={() => list.setPendingOnly(!list.pendingOnly)}>
              Pending
              <span className="font-normal tabular-nums opacity-80">{list.pendingCount}</span>
            </Chip>
          ) : null}
          {list.largeCount > 0 ? (
            <Chip on={list.largeOnly} onClick={() => list.setLargeOnly(!list.largeOnly)}>
              Over {formatMoney(LARGE_PURCHASE, currency, { whole: true })}
              <span className="font-normal tabular-nums opacity-80">{list.largeCount}</span>
            </Chip>
          ) : null}
        </div>
      ) : null}

      {detail}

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

      {matching > 0 || partialNote ? (
        <div className="flex flex-col gap-2 border-t border-cp-border px-4 py-3 sm:px-5">
          <Pagination
            label="Purchases"
            page={list.page}
            pageSize={list.pageSize}
            total={matching}
            pageSizes={PURCHASE_PAGE_SIZES}
            onPageChange={(next) => {
              list.setPage(next);
              document.getElementById('spending-purchases')?.scrollIntoView?.({ block: 'start' });
            }}
            onPageSizeChange={list.setPageSize}
          />
          {partialNote ? <p className="m-0 text-[13px] text-cp-muted">{partialNote}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
