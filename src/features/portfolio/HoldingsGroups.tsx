import { AppIcon } from '@/design/Icons';
import { formatSyncedAgo } from '@/features/connections/connectionSummary';
import { Logo } from '@/design/Logo';
import { SectorIcon } from '@/design/EntityIcon';
import {
  UNCLASSIFIED_KEY,
  type HoldingGroup,
  type HoldingsSort,
} from '@/features/portfolio/holdingsModel';
import { costUnknownNote, listWords, percent, signedMoney, signedPercent, toneClass, wholeMoney } from '@/features/portfolio/holdingsFormat';
import type { TablePlan } from '@/features/portfolio/holdingsColumns';
import { COST_UNKNOWN, COST_UNKNOWN_HINT } from '@/features/portfolio/holdingsRowText';
import {
  HoldingCard,
  HoldingsTableView,
  TodayChange,
  type RowContext,
} from '@/features/portfolio/HoldingRowViews';

interface HoldingsGroupsProps {
  groups: readonly HoldingGroup[];
  layout: 'table' | 'tiles';
  /** Columns of the table, the same for every group. Null: too narrow for a table, rows stack. */
  plan: TablePlan | null;
  ctx: RowContext;
  sort: HoldingsSort;
  onSort: (sort: HoldingsSort) => void;
  isCollapsed: (group: HoldingGroup, index: number) => boolean;
  onToggle: (group: HoldingGroup, index: number) => void;
  logoFor: (institution: string | null | undefined) => string | undefined;
  /** The time "updated 2 h ago" counts from. */
  now: number;
}

function GroupMark({ group, logoFor, ctx }: { group: HoldingGroup; logoFor: HoldingsGroupsProps['logoFor']; ctx: RowContext }) {
  if (group.groupBy === 'account') {
    return <Logo src={logoFor(group.institution)} name={group.institution ?? group.label} size="sm" />;
  }
  if (group.groupBy === 'sector') {
    return (
      <SectorIcon
        name={group.label}
        size="sm"
        slot={group.key === UNCLASSIFIED_KEY ? 'other' : ctx.sectorScale.slot(group.label)}
      />
    );
  }
  if (group.groupBy === 'type' || group.groupBy === 'accountType') return <SectorIcon name={group.label} size="sm" />;
  if (group.groupBy === 'currency') {
    return (
      <span
        aria-hidden="true"
        className="inline-flex h-7 w-9 shrink-0 items-center justify-center rounded-md border border-cp-border bg-cp-card text-[11px] font-medium text-cp-muted"
      >
        {group.label}
      </span>
    );
  }
  return null;
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline gap-1.5">
      <dt className="shrink-0 text-xs text-cp-muted">{label}</dt>
      <dd className="m-0 truncate text-[13px] font-medium tabular-nums text-cp-text">{children}</dd>
    </div>
  );
}

/** Gain of a group over the holdings whose cost is known; "Cost unknown" when none is. */
function GroupGain({ group, currency }: { group: HoldingGroup; currency: string }) {
  if (group.costUnknown >= group.count) {
    return (
      <span className="font-normal text-cp-muted" title={COST_UNKNOWN_HINT}>
        {COST_UNKNOWN}
      </span>
    );
  }
  return (
    <span
      className={toneClass(group.gainBase)}
      title={group.costUnknown > 0 ? `${costUnknownNote(group.costUnknown)}.` : undefined}
    >
      {signedMoney(group.gainBase, currency)}
      {group.gainPercent !== null && ` (${signedPercent(group.gainPercent)})`}
    </span>
  );
}

/**
 * The list as one card: the column header once, then each group as a slim
 * subtotal row (name, count, freshness, value, share, today, gain) that folds
 * its holdings away.
 */
/** "2 h ago", "yesterday", or a date as it is ("Dec 13"). */
function updatedText(iso: string, now: number): string {
  const text = formatSyncedAgo(iso, now);
  return /\d/.test(text.charAt(text.length - 1)) || /^\D+ \d/.test(text) ? text : text.toLowerCase();
}

export function HoldingsGroups({
  groups,
  layout,
  plan,
  ctx,
  sort,
  onSort,
  isCollapsed,
  onToggle,
  logoFor,
  now,
}: HoldingsGroupsProps) {
  const table = layout === 'table' && plan !== null;
  return (
    <div className="min-w-0 overflow-hidden rounded-cp-md border border-cp-border bg-cp-card">
      {table && (
        <div className="border-b border-cp-border" data-testid="holdings-column-header">
          <HoldingsTableView rows={[]} ctx={ctx} plan={plan} sort={sort} onSort={onSort} caption="Columns of the holdings below" part="header" />
        </div>
      )}
      {groups.map((group, index) => {
        const single = group.groupBy === 'none';
        const collapsed = !single && isCollapsed(group, index);
        const bodyId = `holdings-group-${index}`;
        const count = `${group.count} holding${group.count === 1 ? '' : 's'}`;
        const identity = (
          <>
            <GroupMark group={group} logoFor={logoFor} ctx={ctx} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-cp-text">{group.label}</span>
              <span className="block truncate text-xs font-normal text-cp-muted">
                {count}
                {group.groupBy !== 'currency' && group.currencies.length > 0 ? ` · ${listWords(group.currencies)}` : ''}
                {group.updatedAt && (
                  <span data-testid="group-updated"> · updated {updatedText(group.updatedAt, now)}</span>
                )}
                {group.shown && (
                  <span data-testid="group-shown">
                    {' '}
                    · {group.shown.from === group.shown.to ? `row ${group.shown.from}` : `rows ${group.shown.from} to ${group.shown.to}`} on this page
                  </span>
                )}
              </span>
            </span>
          </>
        );
        return (
          <section
            key={group.key}
            aria-label={group.label}
            data-group={group.key}
            className="min-w-0 border-b border-cp-border last:border-b-0"
          >
            <header
              className={`flex flex-col gap-x-5 gap-y-1.5 bg-cp-canvas/60 px-3 py-2 lg:flex-row lg:items-center ${
                collapsed ? '' : 'border-b border-cp-border'
              }`}
            >
              <h2 className="m-0 flex min-w-0 items-center lg:flex-1">
                {single ? (
                  <span className="flex min-w-0 flex-1 items-center gap-2.5 text-left">{identity}</span>
                ) : (
                  <button
                    type="button"
                    aria-expanded={!collapsed}
                    aria-controls={bodyId}
                    aria-label={`${collapsed ? 'Show' : 'Hide'} ${group.label}`}
                    onClick={() => onToggle(group, index)}
                    className="flex min-h-10 min-w-0 flex-1 items-center gap-2.5 rounded-cp bg-transparent text-left hover:bg-cp-canvas"
                  >
                    <AppIcon
                      name="chevronDown"
                      size={14}
                      color="currentColor"
                      className={`shrink-0 text-cp-muted ${collapsed ? '-rotate-90' : ''}`}
                    />
                    {identity}
                  </button>
                )}
              </h2>
              <dl className="m-0 flex flex-wrap items-baseline gap-x-5 gap-y-1 pl-6 lg:pl-0">
                <Stat label="Value">{wholeMoney(group.valueBase, ctx.currency)}</Stat>
                <Stat label="Share">{percent(group.share)}</Stat>
                {group.dayPercent !== null && (
                  <Stat label="Today">
                    <TodayChange value={group.dayPercent} />
                  </Stat>
                )}
                <Stat label={group.costUnknown > 0 && group.costUnknown < group.count ? 'Gain where cost is known' : 'Gain'}>
                  <GroupGain group={group} currency={ctx.currency} />
                </Stat>
              </dl>
            </header>

            {!collapsed && (
              <div id={bodyId}>
                {layout === 'tiles' ? (
                  <ul className="m-0 grid list-none gap-3 p-3 [grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr))]">
                    {group.rows.map((row) => (
                      <li key={row.id} className="min-w-0">
                        <HoldingCard row={row} ctx={ctx} framed />
                      </li>
                    ))}
                  </ul>
                ) : plan ? (
                  <HoldingsTableView
                    rows={group.rows}
                    ctx={ctx}
                    plan={plan}
                    sort={sort}
                    onSort={onSort}
                    caption={`${group.label}: ${count}`}
                    part="rows"
                  />
                ) : (
                  <ul className="m-0 list-none divide-y divide-cp-border p-0">
                    {group.rows.map((row) => (
                      <li key={row.id} className="min-w-0">
                        <HoldingCard row={row} ctx={ctx} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
