import { useCallback, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CurrencySwitch from '@/components/ui/CurrencySwitch';
import { Button } from '@/components/ui/Button';
import { useAmountsHidden } from '@/contexts/useAmountsHidden';
import { createDataColorScale } from '@/design/dataColors';
import { SectorIcon } from '@/design/EntityIcon';
import { AppIcon } from '@/design/Icons';
import { InsightListView } from '@/design/InsightList';
import { Pagination } from '@/design/Pagination';
import { clampPage, pageAfterResize, pageCountOf, pageRange } from '@/design/paginationMath';
import { visibleInsights } from '@/design/insights';
import { useDisplayCurrency } from '@/hooks/useDisplayCurrency';
import { useElementWidth } from '@/hooks/useElementWidth';
import { useInsightPreferences } from '@/hooks/useInsightPreferences';
import { periodLabel, usePortfolioSparklines } from '@/hooks/usePortfolioSparklines';
import type { CurrencyCode } from '@/types/currency';
import type { Holding } from '@/types/portfolio';
import {
  buildFacets,
  buildQuickLooks,
  buildRows,
  facetSelected,
  filterRows,
  groupedRowCount,
  groupRows,
  NO_FILTERS,
  pageOfGroups,
  resolveFilters,
  resolveGroupBy,
  sortRows,
  summarize,
  titleOf,
  UNCLASSIFIED_KEY,
  type GroupBy,
  type HoldingGroup,
  type HoldingsFilters,
  type HoldingsSort,
} from '@/features/portfolio/holdingsModel';
import {
  PAGE_SIZES,
  readHoldingsUrl,
  writeHoldingsUrl,
  type HoldingsUrlState,
  type HoldingsView,
} from '@/features/portfolio/holdingsUrl';
import { buildHoldingsInsights } from '@/features/portfolio/holdingsInsights';
import { holdingsInsightCards } from '@/features/portfolio/holdingsInsightCards';
import { downloadHoldingsCsv } from '@/features/portfolio/exportHoldingsCsv';
import { useInstitutionLogos } from '@/features/portfolio/useInstitutionLogos';
import { useMediaQuery } from '@/features/portfolio/useMediaQuery';
import { HoldingsSummary } from '@/features/portfolio/HoldingsSummary';
import { HoldingsToolbar } from '@/features/portfolio/HoldingsToolbar';
import { HoldingsGroups } from '@/features/portfolio/HoldingsGroups';
import { HoldingsMap } from '@/features/portfolio/HoldingsMap';
import { GainByAccount, MixPanel, type MixItem } from '@/features/portfolio/HoldingsSidebar';
import type { RowContext } from '@/features/portfolio/HoldingRowViews';
import { rowTexts } from '@/features/portfolio/holdingsRowText';
import { planTable } from '@/features/portfolio/holdingsColumns';
import { useRatesPending } from '@/features/portfolio/useRatesPending';

interface HoldingsWorkspaceProps {
  /** Null while the first load is in flight. */
  holdings: Holding[] | null;
  isLoading: boolean;
  onEdit: (holding: Holding) => void;
  onDelete: (symbol: string) => void;
  onSetSector?: (symbol: string, sector: string | null) => Promise<void>;
}

const MAX_INSIGHTS = 3;

/**
 * Everything on the Holdings page below the header once there are holdings:
 * summary, controls, the list in its three views, then insights and the mix
 * and gain panels. Filters, grouping, view, sort, page and page size live in
 * the URL (see holdingsUrl.ts).
 *
 * The table and the tiles are paged as ONE list, group after group: a page is
 * the next 25 (50, 100) holdings whatever the grouping, and a group that is
 * only partly on the page keeps its header with whole-group totals. Paging
 * inside each group would put one pager per group on the page and could not
 * be put in the URL as one `?page=`.
 */
export function HoldingsWorkspace({ holdings, isLoading, onEdit, onDelete, onSetSector }: HoldingsWorkspaceProps) {
  const { displayCurrency, convertAmount } = useDisplayCurrency();
  const [currencyOverride, setCurrencyOverride] = useState<CurrencyCode | null>(null);
  const currency = currencyOverride ?? displayCurrency;
  // Formatted (masked) money is cached in memos below; this makes them refresh when the setting flips.
  const { hidden: amountsHidden } = useAmountsHidden();
  const [searchParams, setSearchParams] = useSearchParams();
  const logoFor = useInstitutionLogos();
  const preferences = useInsightPreferences();
  const isWide = useMediaQuery('(min-width: 768px)');
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const listRef = useRef<HTMLDivElement>(null);
  const listWidth = useElementWidth(listRef);

  // Until exchange rates arrive, amounts in other currencies are not converted and every total would be wrong.
  const ratesPending = useRatesPending(holdings, currency, convertAmount);
  const loading = holdings === null || ratesPending;
  const all = useMemo(() => buildRows(holdings, currency, convertAmount), [holdings, currency, convertAmount]);
  const facets = useMemo(() => buildFacets(all), [all]);
  const quickLooks = useMemo(() => buildQuickLooks(all, facets), [all, facets]);
  const sectorScale = useMemo(
    () =>
      createDataColorScale(
        facets.sectors.filter((facet) => facet.key !== UNCLASSIFIED_KEY).map((facet) => facet.label),
      ),
    [facets],
  );
  const currencyScale = useMemo(
    () => createDataColorScale(facets.currencies.map((facet) => facet.key)),
    [facets],
  );

  const url = useMemo(() => readHoldingsUrl(searchParams), [searchParams]);
  // Until the data is in, nothing can be checked against it: keep the URL's values as they are.
  const filters = useMemo(
    () => (loading ? url.filters : resolveFilters(url.filters, all, facets)),
    [loading, url.filters, all, facets],
  );
  const groupBy = loading ? url.groupBy : resolveGroupBy(url.groupBy, facets);
  const { view, sort, pageSize } = url;

  /**
   * Write state to the URL. Anything that changes which rows are listed or
   * their order (filters, search, sort, grouping) goes back to page 1; only a
   * change of view, or of the page itself, keeps the page.
   */
  const update = useCallback(
    (patch: Partial<HoldingsUrlState>) => {
      const keepsPage = Object.keys(patch).every((key) => key === 'view' || key === 'page' || key === 'pageSize');
      setSearchParams(
        (current) =>
          writeHoldingsUrl(current, {
            filters,
            groupBy,
            view,
            sort,
            pageSize,
            page: keepsPage ? url.page : 1,
            ...patch,
          }),
        { replace: true },
      );
    },
    [setSearchParams, filters, groupBy, view, sort, pageSize, url.page],
  );

  const rows = useMemo(() => sortRows(filterRows(all, filters, facets), sort), [all, filters, facets, sort]);
  const groups = useMemo(() => groupRows(rows, groupBy), [rows, groupBy]);
  const accountGroups = useMemo(() => groupRows(rows, 'account'), [rows]);
  const summary = useMemo(() => summarize(rows), [rows]);

  // One request for every price line on the page; none while there is nothing to draw them for.
  const sparklines = usePortfolioSparklines(all.length > 0);

  // Pages run over the grouped list, group after group.
  const listed = groupedRowCount(groups);
  const pageCount = pageCountOf(listed, pageSize);
  const page = loading ? url.page : clampPage(url.page, pageCount);
  const range = pageRange(page, pageSize, listed);
  const pageGroups = useMemo(() => pageOfGroups(groups, range.from, range.to), [groups, range.from, range.to]);

  const institutionByAccount = useMemo(
    () => new Map(all.map((row) => [row.account.key, row.account.institution])),
    [all],
  );
  const institutionOf = useCallback((key: string) => institutionByAccount.get(key), [institutionByAccount]);

  const ctx = useMemo<RowContext>(
    () => ({
      currency,
      groupBy,
      showToday: facets.hasDayChange,
      showLine: sparklines.available,
      linePeriod: periodLabel(sparklines.days),
      lineOf: sparklines.of,
      sectorScale,
      onEdit,
      onDelete,
      onSetSector,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- amountsHidden: new object so memoised children re-format money
    [currency, groupBy, facets.hasDayChange, sparklines, sectorScale, onEdit, onDelete, onSetSector, amountsHidden],
  );

  // Column widths from what the rows on this page print, the same for every group.
  // Null: the space is too narrow for a table, so the rows stack (always on a phone).
  const plan = useMemo(
    () =>
      isWide
        ? planTable(
            pageGroups.flatMap((group) => group.rows.map((row) => rowTexts(row, currency))),
            listWidth,
            { showToday: facets.hasDayChange, showLine: sparklines.available },
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- amountsHidden: masked text has other widths
    [isWide, pageGroups, currency, listWidth, facets.hasDayChange, sparklines.available, amountsHidden],
  );

  const insights = holdingsInsightCards(buildHoldingsInsights(all, currency), {
    currency,
    label: (symbol) => titleOf(all, symbol),
    onShow: (patch) => {
      update({ filters: { ...NO_FILTERS, ...patch }, view: view === 'map' ? 'table' : view });
      document.getElementById('holdings-list')?.scrollIntoView?.({ block: 'start' });
    },
  });
  const hasInsights = visibleInsights(insights, preferences).length > 0;

  const groupId = (group: HoldingGroup) => `${group.groupBy}:${group.key}`;
  // A page holds a bounded number of rows, so every group on it starts open.
  const isCollapsed = (group: HoldingGroup) => toggled[groupId(group)] ?? false;
  const onToggle = (group: HoldingGroup) =>
    setToggled((current) => ({ ...current, [groupId(group)]: !isCollapsed(group) }));
  const toListTop = () => document.getElementById('holdings-list')?.scrollIntoView?.({ block: 'start' });

  const mix = useMemo((): { title: string; items: MixItem[]; dimension: 'sector' | 'currency' } => {
    if (facets.hasSectors) {
      return {
        title: 'Sector mix of what’s shown',
        dimension: 'sector',
        items: groupRows(rows, 'sector').map((group) => {
          const slot = group.key === UNCLASSIFIED_KEY ? ('other' as const) : sectorScale.slot(group.label);
          return {
            key: group.key,
            label: group.label,
            value: group.valueBase,
            slot,
            icon: <SectorIcon name={group.label} slot={slot} size="sm" />,
          };
        }),
      };
    }
    return {
      title: 'Currency mix of what’s shown',
      dimension: 'currency',
      items: groupRows(rows, 'currency').map((group) => ({
        key: group.key,
        label: group.label,
        value: group.valueBase,
        slot: currencyScale.slot(group.key),
      })),
    };
  }, [facets.hasSectors, rows, sectorScale, currencyScale]);

  const selectedMixKey =
    mix.items.find((item) => facetSelected(mix.dimension, item.key, filters[mix.dimension]))?.key ?? null;

  const setFilters = (next: HoldingsFilters) => update({ filters: next });
  const anyLogo = all.some((row) => row.holding.logoUrl);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="m-0 min-w-0 text-[13px] text-cp-muted">
          Totals in {currency}. Prices stay in each holding’s own currency.
        </p>
        <CurrencySwitch
          value={currency}
          onChange={setCurrencyOverride}
          label="Currency for holdings totals"
          className="[&_select]:min-h-10 md:[&_select]:min-h-0"
        />
      </div>

      <HoldingsSummary summary={summary} totalCount={all.length} currency={currency} isLoading={loading} />

      <HoldingsToolbar
        filters={filters}
        onFiltersChange={setFilters}
        facets={facets}
        quickLooks={quickLooks}
        view={view}
        onViewChange={(next: HoldingsView) => update({ view: next })}
        groupBy={groupBy}
        onGroupByChange={(next: GroupBy) => update({ groupBy: next })}
        sort={sort}
        onSortChange={(next: HoldingsSort) => update({ sort: next })}
        sectorScale={sectorScale}
        logoFor={logoFor}
        institutionOf={institutionOf}
        shownCount={rows.length}
        totalCount={all.length}
      />

      <div className="flex min-w-0 flex-col gap-4">
        <div id="holdings-list" ref={listRef} className="min-w-0 scroll-mt-4">
          <div className="mb-2 flex min-h-10 flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-[15px] font-medium text-cp-text">
              {view === 'map' ? 'Map' : view === 'tiles' ? 'Tiles' : 'Holdings'}
            </h2>
            <Button
              variant="secondary"
              size="sm"
              className="min-h-10 md:min-h-0"
              disabled={rows.length === 0}
              onClick={() => downloadHoldingsCsv(rows, currency)}
              icon={<AppIcon name="download" size={16} color="currentColor" />}
            >
              Export CSV
            </Button>
          </div>

          {loading || (isLoading && all.length === 0) ? (
            <div
              className="flex items-center justify-center gap-2 rounded-cp-md border border-cp-border bg-cp-card py-12 text-cp-muted"
              role="status"
            >
              <AppIcon name="spinner" size={20} color="currentColor" className="animate-spin motion-reduce:animate-none" />
              Loading holdings...
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-cp-md border border-cp-border bg-cp-card px-4 py-10 text-center" data-testid="holdings-no-match">
              <p className="m-0 text-cp-text">No holdings match these filters</p>
              <p className="m-0 mt-1 text-sm text-cp-muted">Clear the search or pick a different filter.</p>
              <Button variant="secondary" size="sm" className="mt-4 min-h-10" onClick={() => setFilters(NO_FILTERS)}>
                Clear filters
              </Button>
            </div>
          ) : view === 'map' ? (
            <HoldingsMap rows={rows} ctx={ctx} hasSectors={facets.hasSectors} height={isWide ? 420 : 360} />
          ) : (
            <HoldingsGroups
              groups={pageGroups}
              layout={view}
              plan={plan}
              ctx={ctx}
              sort={sort}
              onSort={(next) => update({ sort: next })}
              isCollapsed={isCollapsed}
              onToggle={onToggle}
              logoFor={logoFor}
            />
          )}

          {view !== 'map' && rows.length > 0 && !loading && (
            <Pagination
              className="mt-3"
              label="Holdings"
              page={page}
              pageSize={pageSize}
              total={listed}
              pageSizes={PAGE_SIZES}
              onPageChange={(next) => {
                update({ page: next });
                toListTop();
              }}
              onPageSizeChange={(next) => update({ pageSize: next, page: pageAfterResize(page, pageSize, next) })}
            />
          )}

          {anyLogo && (
            <p className="m-0 mt-2 text-right text-xs text-cp-muted">
              <a
                href="https://logo.dev"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center hover:text-cp-text md:min-h-0"
              >
                Logos provided by Logo.dev
              </a>
            </p>
          )}
        </div>

        {!loading && (hasInsights || rows.length > 0) && (
          <div className="grid min-w-0 items-start gap-4 lg:grid-cols-3">
          {hasInsights && (
            <section aria-label="What stands out" className="min-w-0">
              <h2 className="m-0 mb-2 text-[15px] font-medium text-cp-text">What stands out</h2>
              <InsightListView
                insights={insights}
                dismissed={preferences.dismissed}
                muted={preferences.muted}
                onDismiss={(id) => void preferences.dismiss(id)}
                onMute={(kind) => void preferences.mute(kind)}
                max={MAX_INSIGHTS}
                ariaLabel="Holdings insights"
              />
            </section>
          )}
            {rows.length > 0 && (
              <>
            <MixPanel
              title={mix.title}
              items={mix.items}
              selectedKey={selectedMixKey}
              onSelect={(item) =>
                setFilters({
                  ...filters,
                  [mix.dimension]: selectedMixKey === item.key ? null : item.label,
                })
              }
              hint="Select a row to filter the list. This panel follows your filters."
            />
            <GainByAccount groups={accountGroups} currency={currency} logoFor={logoFor} />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
