import { useCallback, useMemo, useRef, useState } from 'react';
import { useAskAiActions, useAskAiItems } from '@/features/chat/session/askAi';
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
import { periodLabel, usePortfolioSparklines, type HoldingSparkline } from '@/hooks/usePortfolioSparklines';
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
  QUICK_LOOK_LABELS,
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
import { buildHoldingsFactPack } from '@/features/portfolio/holdingsFactPack';
import { mergeSmartInsights } from '@/features/insights/smartInsights';
import { useSmartInsights } from '@/features/insights/useSmartInsights';
import { holdingsInsightCards } from '@/features/portfolio/holdingsInsightCards';
import { downloadHoldingsCsv } from '@/features/portfolio/exportHoldingsCsv';
import { useInstitutionLogos } from '@/features/portfolio/useInstitutionLogos';
import { useMediaQuery } from '@/features/portfolio/useMediaQuery';
import { HoldingsSummary } from '@/features/portfolio/HoldingsSummary';
import { HoldingsToolbar } from '@/features/portfolio/HoldingsToolbar';
import { HoldingsGroups } from '@/features/portfolio/HoldingsGroups';
import { HoldingsMap } from '@/features/portfolio/HoldingsMap';
import { HoldingsBreakdown, type BreakdownView } from '@/features/portfolio/HoldingsSidebar';
import { Logo } from '@/design/Logo';
import type { RowContext } from '@/features/portfolio/HoldingRowViews';
import { rowTexts } from '@/features/portfolio/holdingsRowText';
import { planTable } from '@/features/portfolio/holdingsColumns';
import { useRatesPending } from '@/features/portfolio/useRatesPending';
import { HoldingDetails } from '@/features/portfolio/HoldingDetails';
import { rowsOfSecurity, securityKeyOf, summarizeSecurity } from '@/features/portfolio/securityDetails';
import type { HoldingRow } from '@/features/portfolio/holdingsModel';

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
 * a slim summary strip, one line of controls, then the list in its three
 * views with a side panel (Breakdown, What stands out) beside it. Filters, grouping, view, sort, page and page size live in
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
  const [sideOpen, setSideOpen] = useState(false);
  // The holding whose details are open, by the key one security has in every account.
  const [openKey, setOpenKey] = useState<string | null>(null);
  const closeAskAi = useAskAiActions()?.closeDrawer;
  // "Updated 2 h ago" counts from when the page opened.
  const [now] = useState(() => Date.now());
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

  // Every row of the open holding, whatever the filters show. Null once the holding is gone (deleted): the panel then closes itself.
  const openDetails = useMemo(() => summarizeSecurity(rowsOfSecurity(all, openKey)), [all, openKey]);
  const openTitle = openDetails?.title ?? null;
  const onOpen = useCallback(
    (row: HoldingRow) => {
      setOpenKey(securityKeyOf(row));
      // One panel beside the page at a time: the details take the place of Ask AI.
      closeAskAi?.();
    },
    [closeAskAi],
  );
  const closeDetails = useCallback(() => setOpenKey(null), []);
  const isOpen = useCallback((row: HoldingRow) => openKey !== null && securityKeyOf(row) === openKey, [openKey]);

  // What Ask AI is told this page shows: the names of the filters, never the values on screen.
  useAskAiItems([
    openTitle !== null && { label: 'Holding', value: openTitle },
    groupBy !== 'none' && { label: 'Grouped', value: `By ${groupBy === 'accountType' ? 'account type' : groupBy}` },
    view !== 'table' && { label: 'View', value: view },
    filters.q !== '' && { label: 'Search', value: filters.q },
    filters.account !== null && { label: 'Account', value: filters.account },
    filters.sector !== null && { label: 'Sector', value: filters.sector },
    filters.type !== null && { label: 'Type', value: filters.type },
    filters.currency !== null && { label: 'Currency', value: filters.currency },
    filters.look !== null && { label: 'Showing', value: QUICK_LOOK_LABELS[filters.look] },
  ]);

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
  // Kept between renders: the chart is rebuilt only when the prices change.
  const openPriceKey = openDetails?.priceKey ?? null;
  const openLine = useMemo<HoldingSparkline>(
    () => (sparklines.available ? sparklines.of(openPriceKey) : { status: 'none', reason: 'no_prices' }),
    [sparklines, openPriceKey],
  );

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
      onOpen,
      isOpen,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- amountsHidden: new object so memoised children re-format money
    [currency, groupBy, facets.hasDayChange, sparklines, sectorScale, onEdit, onDelete, onSetSector, onOpen, isOpen, amountsHidden],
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

  const ruleFacts = useMemo(() => buildHoldingsInsights(all, currency), [all, currency]);
  const factPack = useMemo(() => (loading ? null : buildHoldingsFactPack(all, ruleFacts, currency)), [loading, all, ruleFacts, currency]);
  const smartInsights = useSmartInsights('holdings', factPack);
  const ruleInsights = holdingsInsightCards(ruleFacts, {
    currency,
    label: (symbol) => titleOf(all, symbol),
    onShow: (patch) => {
      update({ filters: { ...NO_FILTERS, ...patch }, view: view === 'map' ? 'table' : view });
      document.getElementById('holdings-list')?.scrollIntoView?.({ block: 'start' });
    },
  });
  // AI-written insights first, then the rules they do not cover. Without an answer: the rules, as before.
  const insights = mergeSmartInsights(ruleInsights, smartInsights, currency);
  const hasInsights = visibleInsights(insights, preferences).length > 0;

  const groupId = (group: HoldingGroup) => `${group.groupBy}:${group.key}`;
  // A page holds a bounded number of rows, so every group on it starts open.
  const isCollapsed = (group: HoldingGroup) => toggled[groupId(group)] ?? false;
  const onToggle = (group: HoldingGroup) =>
    setToggled((current) => ({ ...current, [groupId(group)]: !isCollapsed(group) }));
  const toListTop = () => document.getElementById('holdings-list')?.scrollIntoView?.({ block: 'start' });

  // The splits of what is on screen, for the Breakdown panel. Each follows the filters.
  const breakdown = useMemo((): BreakdownView[] => {
    const accountScale = createDataColorScale(accountGroups.map((group) => group.key));
    const selectedIn = (dimension: 'sector' | 'account' | 'currency', keys: readonly string[]) =>
      keys.find((key) => facetSelected(dimension, key, filters[dimension])) ?? null;
    const sectors = facets.hasSectors ? groupRows(rows, 'sector') : [];
    const currencies = groupRows(rows, 'currency');
    return [
      {
        dimension: 'sector' as const,
        label: 'Sector',
        selectedKey: selectedIn('sector', sectors.map((group) => group.key)),
        items: sectors.map((group) => {
          const slot = group.key === UNCLASSIFIED_KEY ? ('other' as const) : sectorScale.slot(group.label);
          return {
            key: group.key,
            label: group.label,
            value: group.valueBase,
            slot,
            icon: <SectorIcon name={group.label} slot={slot} size="sm" />,
          };
        }),
      },
      {
        dimension: 'account' as const,
        label: 'Account',
        selectedKey: selectedIn('account', accountGroups.map((group) => group.key)),
        items: accountGroups.map((group) => ({
          key: group.key,
          label: group.label,
          value: group.valueBase,
          slot: accountScale.slot(group.key),
          icon: <Logo src={logoFor(group.institution)} name={group.institution ?? group.label} size="xs" />,
        })),
      },
      {
        dimension: 'currency' as const,
        label: 'Currency',
        selectedKey: selectedIn('currency', currencies.map((group) => group.key)),
        items: currencies.map((group) => ({
          key: group.key,
          label: group.label,
          value: group.valueBase,
          slot: currencyScale.slot(group.key),
        })),
      },
    ];
  }, [facets.hasSectors, rows, accountGroups, filters, sectorScale, currencyScale, logoFor]);

  const setFilters = (next: HoldingsFilters) => update({ filters: next });
  const anyLogo = all.some((row) => row.holding.logoUrl);

  const hasSide = !loading && (hasInsights || rows.length > 0);

  return (
    <div className="flex min-w-0 flex-col gap-3">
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
        trailing={
          <>
            <span title={`Totals in ${currency}. Prices stay in each holding’s own currency.`}>
              <CurrencySwitch
                value={currency}
                onChange={setCurrencyOverride}
                label="Currency for holdings totals"
                compact
                className="[&_select]:min-h-10 md:[&_select]:min-h-9"
              />
            </span>
            <Button
              variant="secondary"
              size="sm"
              className="min-h-10 whitespace-nowrap md:min-h-9"
              disabled={rows.length === 0}
              onClick={() => downloadHoldingsCsv(rows, currency)}
              icon={<AppIcon name="download" size={16} color="currentColor" />}
            >
              Export CSV
            </Button>
          </>
        }
      />

      <div className={`grid min-w-0 items-start gap-4 ${hasSide ? 'xl:grid-cols-[minmax(0,1fr)_248px]' : ''}`}>
        {hasSide && (
          // Beside the list on a wide screen; on a phone one folded row above it, so the list stays near the top.
          <aside aria-label="Breakdown and what stands out" className="flex min-w-0 flex-col gap-3 xl:order-last">
            <button
              type="button"
              aria-expanded={sideOpen}
              aria-controls="holdings-side"
              onClick={() => setSideOpen((open) => !open)}
              className="flex min-h-10 items-center justify-between gap-2 rounded-cp-md border border-cp-border bg-cp-card px-4 text-left text-[13px] font-medium text-cp-text xl:hidden"
            >
              Breakdown and what stands out
              <AppIcon name="chevronDown" size={14} color="currentColor" className={sideOpen ? 'rotate-180' : ''} />
            </button>
            <div id="holdings-side" className={`${sideOpen ? 'flex' : 'hidden'} min-w-0 flex-col gap-3 xl:flex`}>
              {rows.length > 0 && (
                <HoldingsBreakdown
                  views={breakdown}
                  currency={currency}
                  onSelect={(dimension, item, selected) => setFilters({ ...filters, [dimension]: selected ? null : item.label })}
                />
              )}
              {hasInsights && (
                <InsightListView
                  variant="rows"
                  title="What stands out"
                  insights={insights}
                  dismissed={preferences.dismissed}
                  muted={preferences.muted}
                  onDismiss={(id) => void preferences.dismiss(id)}
                  onMute={(kind) => void preferences.mute(kind)}
                  max={MAX_INSIGHTS}
                  ariaLabel="What stands out"
                  className="[&_p]:!pl-0 [&_div]:!pl-0"
                />
              )}
            </div>
          </aside>
        )}

        <div id="holdings-list" ref={listRef} className="min-w-0 scroll-mt-4">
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
              now={now}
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

      </div>

      {openDetails && (
        <HoldingDetails
          details={openDetails}
          line={openLine}
          currency={currency}
          onClose={closeDetails}
          onEdit={onEdit}
        />
      )}
    </div>
  );
}
