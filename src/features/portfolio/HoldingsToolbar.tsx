import { useState, type ReactNode } from 'react';
import { AppIcon } from '@/design/Icons';
import { Logo } from '@/design/Logo';
import { SectorIcon } from '@/design/EntityIcon';
import { Segmented, type SegmentedOption } from '@/design/Segmented';
import { Select } from '@/design/Select';
import type { DataColorScale } from '@/design/dataColors';
import {
  activeFilterCount,
  facetSelected,
  NO_FILTERS,
  UNCLASSIFIED_KEY,
  type Facet,
  type GroupBy,
  type HoldingsFacets,
  type HoldingsFilters,
  type HoldingsSort,
  type QuickLook,
  type SortColumn,
} from '@/features/portfolio/holdingsModel';
import type { HoldingsView } from '@/features/portfolio/holdingsUrl';
import { collapsedChips, MAX_CHIPS } from '@/features/portfolio/filterChips';

interface HoldingsToolbarProps {
  filters: HoldingsFilters;
  onFiltersChange: (filters: HoldingsFilters) => void;
  facets: HoldingsFacets;
  quickLooks: readonly QuickLook[];
  view: HoldingsView;
  onViewChange: (view: HoldingsView) => void;
  groupBy: GroupBy;
  onGroupByChange: (groupBy: GroupBy) => void;
  sort: HoldingsSort;
  onSortChange: (sort: HoldingsSort) => void;
  sectorScale: DataColorScale;
  logoFor: (institution: string | null | undefined) => string | undefined;
  /** Institution of each account facet, by account key. */
  institutionOf: (accountKey: string) => string | undefined;
  shownCount: number;
  totalCount: number;
  /** Controls at the end of the first line (currency, export). */
  trailing?: ReactNode;
}

const VIEW_OPTIONS: SegmentedOption<HoldingsView>[] = [
  { value: 'table', label: 'Table' },
  { value: 'tiles', label: 'Tiles' },
  { value: 'map', label: 'Map' },
];

const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: 'value-desc', label: 'Value, high to low' },
  { value: 'value-asc', label: 'Value, low to high' },
  { value: 'gain-desc', label: 'Gain, high to low' },
  { value: 'gain-asc', label: 'Gain, low to high' },
  { value: 'gainPercent-desc', label: 'Gain %, high to low' },
  { value: 'gainPercent-asc', label: 'Gain %, low to high' },
  { value: 'today-desc', label: 'Today, best first' },
  { value: 'today-asc', label: 'Today, worst first' },
  { value: 'symbol-asc', label: 'Symbol, A to Z' },
  { value: 'symbol-desc', label: 'Symbol, Z to A' },
  { value: 'shares-desc', label: 'Quantity, high to low' },
  { value: 'price-desc', label: 'Price, high to low' },
  { value: 'avgCost-desc', label: 'Average cost, high to low' },
];

const rowLabel = 'w-[4.5rem] shrink-0 pt-2.5 text-xs font-medium text-cp-muted md:pt-2';

/** Filter chip: a toggle button, at least 40px tall on touch screens. */
export function FilterChip({
  selected,
  onClick,
  children,
  count,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex min-h-10 min-w-0 max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] font-medium transition-colors duration-150 md:min-h-8 ${
        selected
          ? 'border-cp-accent bg-cp-accent-soft text-cp-accent'
          : 'border-cp-border bg-transparent text-cp-muted hover:border-cp-border-strong hover:text-cp-text'
      }`}
    >
      {children}
      {count !== undefined && <span className="shrink-0 font-normal tabular-nums opacity-80">{count}</span>}
    </button>
  );
}

/**
 * One labelled row of filter chips. At most `MAX_CHIPS` show at first; "+N
 * more" opens the rest and "Show less" folds them again. The chips wrap, so
 * nothing scrolls sideways.
 */
interface ChipItem {
  key: string;
  selected: boolean;
  node: ReactNode;
}

function ChipRow({ label, items }: { label: string; items: readonly ChipItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : collapsedChips(items);
  const hidden = items.length - shown.length;
  const toggleClass =
    'inline-flex min-h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-cp-border-strong bg-transparent px-3 text-[13px] font-medium text-cp-accent hover:bg-cp-canvas md:min-h-8';
  return (
    <div className="flex min-w-0 items-start gap-2" role="group" aria-label={`Filter by ${label.toLowerCase()}`}>
      <span className={rowLabel}>{label}</span>
      <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
        {shown.map((item) => (
          <span key={item.key} className="inline-flex min-w-0 max-w-full">
            {item.node}
          </span>
        ))}
        {(hidden > 0 || expanded) && items.length > MAX_CHIPS && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={expanded ? `Show fewer ${label.toLowerCase()} filters` : `Show ${hidden} more ${label.toLowerCase()} filters`}
            onClick={() => setExpanded((open) => !open)}
            className={toggleClass}
            data-chip-toggle
          >
            {expanded ? 'Show less' : `+${hidden} more`}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * One line of controls for the Holdings page: search, grouping, sort, the
 * filter chips behind "Filters", and the view. Quick looks stay in sight.
 */
export function HoldingsToolbar({
  filters,
  onFiltersChange,
  facets,
  quickLooks,
  view,
  onViewChange,
  groupBy,
  onGroupByChange,
  sort,
  onSortChange,
  sectorScale,
  logoFor,
  institutionOf,
  shownCount,
  totalCount,
  trailing,
}: HoldingsToolbarProps) {
  // The chip rows sit behind "Filters". They start open when a link or an earlier choice set one of them.
  const chipFilters = [filters.account, filters.sector, filters.type, filters.currency].filter((value) => value !== null).length;
  const [filtersOpen, setFiltersOpen] = useState(chipFilters > 0);
  // The box keeps its own text so typing never waits on the URL; it follows the
  // URL again whenever the search changes from outside (Clear filters, a link).
  const [query, setQuery] = useState(filters.q);
  const [seenQuery, setSeenQuery] = useState(filters.q);
  if (filters.q !== seenQuery) {
    setSeenQuery(filters.q);
    setQuery(filters.q);
  }
  const active = activeFilterCount(filters);
  const set = (patch: Partial<HoldingsFilters>) => onFiltersChange({ ...filters, ...patch });

  const groupOptions: { value: GroupBy; label: string }[] = [
    { value: 'account', label: 'Account' },
    ...(facets.hasAccountTypes ? [{ value: 'accountType' as const, label: 'Account type' }] : []),
    ...(facets.hasSectors ? [{ value: 'sector' as const, label: 'Sector' }] : []),
    { value: 'currency', label: 'Currency' },
    ...(facets.hasTypes ? [{ value: 'type' as const, label: 'Type' }] : []),
    { value: 'none', label: 'None' },
  ];

  const sortValue = `${sort.column}-${sort.direction}`;
  const sortOptions = SORT_OPTIONS.filter(
    (option) => facets.hasDayChange || !option.value.startsWith('today'),
  );
  const knownSort = sortOptions.some((option) => option.value === sortValue);

  const chips = (
    dimension: 'account' | 'sector' | 'type' | 'currency',
    list: readonly Facet[],
    icon: (facet: Facet) => ReactNode,
  ): ChipItem[] => {
    const value = filters[dimension];
    const matched = list.some((facet) => facetSelected(dimension, facet.key, value));
    const items: ChipItem[] = [];
    // A deep link can name something broader than one chip (a whole institution).
    if (value !== null && !matched) {
      items.push({
        key: '__value__',
        selected: true,
        node: (
          <FilterChip selected onClick={() => set({ [dimension]: null })}>
            <span className="truncate">{value}</span>
            <AppIcon name="close" size={12} color="currentColor" />
          </FilterChip>
        ),
      });
    }
    for (const facet of list) {
      const selected = facetSelected(dimension, facet.key, value);
      items.push({
        key: facet.key,
        selected,
        node: (
          <FilterChip selected={selected} count={facet.count} onClick={() => set({ [dimension]: selected ? null : facet.label })}>
            {icon(facet)}
            <span className="truncate">{facet.label}</span>
          </FilterChip>
        ),
      });
    }
    return items;
  };

  const showRow = (list: readonly Facet[], value: string | null) => list.length > 1 || value !== null;

  const control = 'flex min-w-0 max-w-full items-center gap-2';
  const controlLabel = 'shrink-0 text-xs font-medium text-cp-muted';

  return (
    <section aria-label="Find and arrange holdings" className="flex flex-col gap-2.5 rounded-cp-md border border-cp-border bg-cp-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <label className="relative min-w-0 flex-[1_1_120px]">
          <span className="sr-only">Search holdings</span>
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cp-muted">
            <AppIcon name="search" size={16} color="currentColor" />
          </span>
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSeenQuery(event.target.value);
              set({ q: event.target.value });
            }}
            placeholder="Search holdings"
            className="h-10 w-full rounded-cp border border-cp-border bg-cp-canvas pl-9 pr-3 text-sm text-cp-text placeholder:text-cp-muted focus:border-cp-accent focus:outline-none md:h-9"
          />
        </label>

        {view !== 'map' && (
          <label className={control}>
            <span className={controlLabel}>Group</span>
            <Select
              aria-label="Group by"
              value={groupBy}
              onChange={(event) => onGroupByChange(event.target.value as GroupBy)}
            >
              {groupOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </label>
        )}

        {view !== 'map' && (
          <label className={control}>
            <span className={controlLabel}>Sort</span>
            <Select
              value={knownSort ? sortValue : 'value-desc'}
              onChange={(event) => {
                const [column, direction] = event.target.value.split('-');
                onSortChange({ column: column as SortColumn, direction: direction as 'asc' | 'desc' });
              }}
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </label>
        )}

        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls="holdings-filter-panel"
          onClick={() => setFiltersOpen((open) => !open)}
          className={`inline-flex min-h-10 items-center gap-1.5 rounded-cp border px-3 text-[13px] font-medium md:min-h-9 ${
            chipFilters > 0 ? 'border-cp-accent bg-cp-accent-soft text-cp-accent' : 'border-cp-border bg-transparent text-cp-text hover:border-cp-border-strong'
          }`}
        >
          <AppIcon name="filter" size={14} color="currentColor" />
          Filters{chipFilters > 0 ? ` · ${chipFilters}` : ''}
          <AppIcon name="chevronDown" size={14} color="currentColor" className={filtersOpen ? 'rotate-180' : ''} />
        </button>

        <Segmented ariaLabel="View" options={VIEW_OPTIONS} value={view} onChange={onViewChange} className="[&>button]:min-h-10 md:[&>button]:min-h-8" />

        {trailing}
      </div>

      {filtersOpen && (
        <div id="holdings-filter-panel" className="flex min-w-0 flex-col gap-2 border-t border-cp-border pt-2.5">
          {showRow(facets.accounts, filters.account) && (
            <ChipRow
              label="Account"
              items={chips('account', facets.accounts, (facet) => (
                <Logo src={logoFor(institutionOf(facet.key))} name={facet.label} size="xs" />
              ))}
            />
          )}
          {facets.hasSectors && showRow(facets.sectors, filters.sector) && (
            <ChipRow
              label="Sector"
              items={chips('sector', facets.sectors, (facet) => (
                <SectorIcon
                  name={facet.label}
                  size="sm"
                  slot={facet.key === UNCLASSIFIED_KEY ? 'other' : sectorScale.slot(facet.label)}
                />
              ))}
            />
          )}
          {facets.hasTypes && showRow(facets.types, filters.type) && (
            <ChipRow
              label="Type"
              items={chips('type', facets.types, (facet) => (
                <SectorIcon name={facet.label} size="sm" />
              ))}
            />
          )}
          {showRow(facets.currencies, filters.currency) && (
            <ChipRow label="Currency" items={chips('currency', facets.currencies, () => null)} />
          )}
        </div>
      )}

      {quickLooks.length > 0 && (
        <ChipRow
          label="Quick looks"
          items={quickLooks.map((look) => ({
            key: look.id,
            selected: filters.look === look.id,
            node: (
              <FilterChip
                selected={filters.look === look.id}
                count={look.count}
                onClick={() => set({ look: filters.look === look.id ? null : look.id })}
              >
                {look.label}
              </FilterChip>
            ),
          }))}
        />
      )}

      <div className="flex flex-wrap items-center gap-x-3">
        <p className="m-0 text-[13px] text-cp-muted tabular-nums" aria-live="polite" data-testid="holdings-count">
          {shownCount === totalCount
            ? `${totalCount} holding${totalCount === 1 ? '' : 's'}`
            : `Showing ${shownCount} of ${totalCount} holdings`}
        </p>
        {active > 0 && (
          <button
            type="button"
            onClick={() => onFiltersChange(NO_FILTERS)}
            className="inline-flex min-h-10 items-center rounded-md bg-transparent px-1 text-[13px] font-medium text-cp-accent hover:underline md:min-h-8"
          >
            Clear filters
          </button>
        )}
      </div>
    </section>
  );
}
