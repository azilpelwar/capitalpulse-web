import { useId, useState, type FormEvent } from 'react';
import { AppIcon } from '@/design/Icons';
import { Select } from '@/design/Select';
import { clampPage, PAGE_GAP, pageCountOf, pageItems, pageRange } from '@/design/paginationMath';

interface PaginationProps {
  /** Current page, counted from 1. Out of range values are shown as the nearest page. */
  page: number;
  pageSize: number;
  /** Number of rows in all. */
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizes?: readonly number[];
  /** What is being paged, for the accessible names: "Holdings". */
  label: string;
  className?: string;
}

const control =
  'inline-flex h-10 min-w-10 items-center justify-center rounded-cp border border-cp-border bg-transparent px-2 text-[13px] font-medium tabular-nums text-cp-text transition-colors hover:border-cp-border-strong hover:bg-cp-canvas disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-cp-border disabled:hover:bg-transparent md:h-9 md:min-w-9';

/**
 * Pages of a long list: "Showing 26 to 50 of 141", a page size, previous and
 * next, numbered pages with gaps, and a box to jump to any page. Every control
 * is a native button, select or input, so the keyboard works as expected.
 * On a phone the numbered buttons give way to "Page 2 of 6".
 *
 * The component holds no page state: the page lives with the caller (the URL).
 */
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizes = [25, 50, 100],
  label,
  className = '',
}: PaginationProps) {
  const id = useId();
  const [jump, setJump] = useState('');
  const pageCount = pageCountOf(total, pageSize);
  const current = clampPage(page, pageCount);
  const { from, to } = pageRange(current, pageSize, total);
  const sizes = pageSizes.includes(pageSize) ? pageSizes : [...pageSizes, pageSize].sort((a, b) => a - b);
  const go = (next: number) => {
    const target = clampPage(next, pageCount);
    if (target !== current) onPageChange(target);
  };
  const submitJump = (event: FormEvent) => {
    event.preventDefault();
    const wanted = Number(jump);
    if (jump.trim() !== '' && Number.isFinite(wanted)) go(wanted);
    setJump('');
  };

  if (total <= 0) return null;

  return (
    <nav
      aria-label={`${label} pages`}
      data-testid="pagination"
      className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-3 text-[13px] text-cp-muted ${className}`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="m-0 tabular-nums" aria-live="polite" data-testid="pagination-range">
          Showing {from.toLocaleString('en-US')} to {to.toLocaleString('en-US')} of {total.toLocaleString('en-US')}
        </p>
        {onPageSizeChange && (
          <label className="flex items-center gap-2">
            <span className="shrink-0">Per page</span>
            <Select
              size="sm"
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              aria-label={`${label} per page`}
            >
              {sizes.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </Select>
          </label>
        )}
      </div>

      {pageCount > 1 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-1">
            <button type="button" className={control} onClick={() => go(current - 1)} disabled={current <= 1} aria-label="Previous page">
              <AppIcon name="chevronDown" size={14} color="currentColor" className="rotate-90" />
            </button>
            <ol className="m-0 hidden list-none items-center gap-1 p-0 sm:flex">
              {pageItems(current, pageCount).map((item, index) =>
                item === PAGE_GAP ? (
                  <li key={`gap-${index}`} aria-hidden="true" className="inline-flex h-9 min-w-6 items-center justify-center">
                    …
                  </li>
                ) : (
                  <li key={item}>
                    <button
                      type="button"
                      onClick={() => go(item)}
                      aria-label={`Page ${item}`}
                      aria-current={item === current ? 'page' : undefined}
                      className={`${control} ${item === current ? '!border-cp-accent bg-cp-accent-soft !text-cp-accent' : ''}`}
                    >
                      {item}
                    </button>
                  </li>
                ),
              )}
            </ol>
            <span className="px-1 tabular-nums text-cp-text sm:hidden" data-testid="pagination-compact">
              Page {current} of {pageCount}
            </span>
            <button type="button" className={control} onClick={() => go(current + 1)} disabled={current >= pageCount} aria-label="Next page">
              <AppIcon name="chevronDown" size={14} color="currentColor" className="-rotate-90" />
            </button>
          </div>

          <form onSubmit={submitJump} noValidate className="flex items-center gap-2">
            <label htmlFor={`${id}-jump`} className="shrink-0">
              Go to page
            </label>
            <input
              id={`${id}-jump`}
              type="number"
              inputMode="numeric"
              min={1}
              max={pageCount}
              step={1}
              value={jump}
              onChange={(event) => setJump(event.target.value)}
              placeholder={String(current)}
              className="h-10 w-16 rounded-cp border border-cp-border bg-cp-canvas px-2 text-center text-[13px] tabular-nums text-cp-text placeholder:text-cp-muted focus:border-cp-accent focus:outline-none md:h-9"
            />
            <button type="submit" className={control} disabled={jump.trim() === ''}>
              Go
            </button>
          </form>
        </div>
      )}
    </nav>
  );
}
