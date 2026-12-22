import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CurrencySwitch from '@/components/ui/CurrencySwitch';
import { Button } from '@/components/ui/Button';
import { useAmountsHidden } from '@/contexts/useAmountsHidden';
import { createDataColorScale } from '@/design/dataColors';
import { SectorIcon } from '@/design/EntityIcon';
import { AppIcon } from '@/design/Icons';
import { InsightListView } from '@/design/InsightList';
import { visibleInsights } from '@/design/insights';
import { useDisplayCurrency } from '@/hooks/useDisplayCurrency';
import { useInsightPreferences } from '@/hooks/useInsightPreferences';
import type { CurrencyCode } from '@/types/currency';
import type { Holding } from '@/types/portfolio';
import {
  activeFilterCount,
  buildFacets,
  buildQuickLooks,
  buildRows,
  facetSelected,
  filterRows,
  groupRows,
  NO_FILTERS,
  resolveFilters,
  resolveGroupBy,
  sortRows,
  summarize,
  UNCLASSIFIED_KEY,
  type GroupBy,
  type HoldingGroup,
  type HoldingsFilters,
  type HoldingsSort,
} from '@/features/portfolio/holdingsModel';
import {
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

interface HoldingsWorkspaceProps {
  /** Null while the first load is in flight. */
  holdings: Holding[] | null;
  isLoading: boolean;
  onEdit: (holding: Holding) => void;
  onDelete: (symbol: string) => void;
  onSetSector?: (symbol: string, sector: string | null) => Promise<void>;
}

/** Groups after this many start collapsed (until the user filters or opens them). */
const OPEN_GROUPS = 4;
const MAX_INSIGHTS = 3;

/**
 * Everything on the Holdings page below the header once there are holdings:
 * summary, controls, the list in its three views, insights and the side panels.
 * Filters, grouping, view and sort live in the URL (see holdingsUrl.ts).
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

  const loading = holdings === null;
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
  const { view, sort } = url;

  const update = useCallback(
    (patch: Partial<HoldingsUrlState>) => {
      setSearchParams(
        (current) => writeHoldingsUrl(current, { filters, groupBy, view, sort, ...patch }),
        { replace: true },
      );
    },
    [setSearchParams, filters, groupBy, view, sort],
  );

  const rows = useMemo(() => sortRows(filterRows(all, filters, facets), sort), [all, filters, facets, sort]);
  const groups = useMemo(() => groupRows(rows, groupBy), [rows, groupBy]);
  const accountGroups = useMemo(() => groupRows(rows, 'account'), [rows]);
  const summary = useMemo(() => summarize(rows), [rows]);
  const filterCount = activeFilterCount(filters);

  const institutionByAccount = useMemo(
    () => new Map(all.map((row) => [row.account.key, row.account.institution])),
    [all],
  );
  const institutionOf = useCallback((key: string) => institutionByAccount.get(key), [institutionByAccount]);

  const ctx = useMemo<RowContext>(
    () => ({ currency, groupBy, showToday: facets.hasDayChange, sectorScale, onEdit, onDelete, onSetSector }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- amountsHidden: new object so memoised children re-format money
    [currency, groupBy, facets.hasDayChange, sectorScale, onEdit, onDelete, onSetSector, amountsHidden],
  );

  const insights = holdingsInsightCards(buildHoldingsInsights(all, currency), {
    currency,
    onShow: (patch) => {
      update({ filters: { ...NO_FILTERS, ...patch }, view: view === 'map' ? 'table' : view });
      document.getElementById('holdings-list')?.scrollIntoView?.({ block: 'start' });
    },
  });
  const hasInsights = visibleInsights(insights, preferences).length > 0;

  const groupId = (group: HoldingGroup) => `${group.groupBy}:${group.key}`;
  const isCollapsed = (group: HoldingGroup, index: number) =>
    toggled[groupId(group)] ?? (filterCount === 0 && index >= OPEN_GROUPS);
  const onToggle = (group: HoldingGroup, index: number) =>
    setToggled((current) => ({ ...current, [groupId(group)]: !isCollapsed(group, index) }));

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

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_300px] xl:grid-rows-[auto_1fr] xl:items-start">
        {hasInsights && (
          <section aria-label="What stands out" className="min-w-0 xl:col-start-2 xl:row-start-1">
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

        <div
          id="holdings-list"
          className={`min-w-0 scroll-mt-4 xl:col-start-1 xl:row-start-1 ${hasInsights ? 'xl:row-span-2' : ''}`}
        >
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
              groups={groups}
              layout={view}
              isWide={isWide}
              ctx={ctx}
              sort={sort}
              onSort={(next) => update({ sort: next })}
              isCollapsed={isCollapsed}
              onToggle={onToggle}
              logoFor={logoFor}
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

        {rows.length > 0 && (
          <div className={`flex min-w-0 flex-col gap-4 xl:col-start-2 ${hasInsights ? 'xl:row-start-2' : 'xl:row-start-1'}`}>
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
          </div>
        )}
      </div>
    </div>
  );
}
