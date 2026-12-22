import { AppIcon } from '@/design/Icons';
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
}

function GroupMark({ group, logoFor, ctx }: { group: HoldingGroup; logoFor: HoldingsGroupsProps['logoFor']; ctx: RowContext }) {
  if (group.groupBy === 'account') {
    return <Logo src={logoFor(group.institution)} name={group.institution ?? group.label} size="lg" />;
  }
  if (group.groupBy === 'sector') {
    return (
      <SectorIcon
        name={group.label}
        size="lg"
        slot={group.key === UNCLASSIFIED_KEY ? 'other' : ctx.sectorScale.slot(group.label)}
      />
    );
  }
  if (group.groupBy === 'type' || group.groupBy === 'accountType') return <SectorIcon name={group.label} size="lg" />;
  if (group.groupBy === 'currency') {
    return (
      <span
        aria-hidden="true"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cp-border bg-cp-canvas text-[11px] font-medium text-cp-muted"
      >
        {group.label}
      </span>
    );
  }
  return null;
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-cp-muted">{label}</dt>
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

/** One card per group: header with the logo or icon and subtotals, then its rows. */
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
}: HoldingsGroupsProps) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {groups.map((group, index) => {
        const single = group.groupBy === 'none';
        const collapsed = !single && isCollapsed(group, index);
        const bodyId = `holdings-group-${index}`;
        const count = `${group.count} holding${group.count === 1 ? '' : 's'}`;
        const toggle = (
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-controls={bodyId}
            aria-label={`${collapsed ? 'Show' : 'Hide'} ${group.label}`}
            onClick={() => onToggle(group, index)}
            className="inline-flex h-10 shrink-0 items-center gap-1 rounded-cp bg-transparent px-2 text-[13px] font-medium text-cp-accent hover:bg-cp-canvas"
          >
            {collapsed ? 'Show' : 'Hide'}
            <AppIcon name="chevronDown" size={14} color="currentColor" className={collapsed ? '' : 'rotate-180'} />
          </button>
        );
        return (
          <section
            key={group.key}
            aria-label={group.label}
            data-group={group.key}
            className="min-w-0 overflow-hidden rounded-cp-md border border-cp-border bg-cp-card"
          >
            <header className="flex flex-col gap-3 border-b border-cp-border px-4 py-3 last:border-b-0 lg:flex-row lg:items-center lg:gap-5">
              <div className="flex min-w-0 items-center gap-3 lg:flex-1">
                <GroupMark group={group} logoFor={logoFor} ctx={ctx} />
                <div className="min-w-0 flex-1">
                  <h2 className="m-0 truncate text-[15px] font-medium text-cp-text">{group.label}</h2>
                  <p className="m-0 truncate text-xs text-cp-muted">
                    {count}
                    {group.groupBy !== 'currency' && group.currencies.length > 0
                      ? ` · ${listWords(group.currencies)}`
                      : ''}
                    {group.shown && (
                      <span data-testid="group-shown">
                        {' '}
                        · {group.shown.from === group.shown.to ? `row ${group.shown.from}` : `rows ${group.shown.from} to ${group.shown.to}`} on this page
                      </span>
                    )}
                  </p>
                </div>
                {!single && <span className="lg:hidden">{toggle}</span>}
              </div>
              <dl className="m-0 grid grid-cols-2 gap-x-5 gap-y-2 sm:flex sm:flex-wrap sm:items-center">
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
              {!single && <span className="hidden lg:block">{toggle}</span>}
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
