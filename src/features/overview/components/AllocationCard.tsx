import { useMemo, useState } from 'react';
import { SectorIcon } from '@/design/EntityIcon';
import { Segmented } from '@/design/Segmented';
import { DonutChart } from '@/design/charts/DonutChart';
import { createDataColorScale, dataColorVar, DATA_SLOT_COUNT } from '@/design/dataColors';
import { CardNote, OverviewCard, SEGMENTED_TOUCH } from '@/features/overview/components/OverviewCard';
import {
  formatMoney,
  formatShare,
  formatSignedMoney,
  formatSignedPercent,
  gainLossClass,
} from '@/features/overview/overviewFormat';
import { foldRows, type Split, type SplitDimension } from '@/features/overview/overviewModel';

interface AllocationCardProps {
  /** The splits the data supports (`buildSplits`), money already in the display currency. */
  splits: readonly Split[];
  currency: string;
  /** True when chequing / savings balances are part of the numbers. */
  includesCash?: boolean;
  /** Rows listed before "+N more". */
  limit?: number;
}

const DIMENSION_LABEL: Record<SplitDimension, string> = {
  currency: 'Currency',
  institution: 'Institution',
  account: 'Account type',
  assetClass: 'Asset class',
  sector: 'Sector',
};

/** Shorter names for a phone, so every view fits the control. */
const DIMENSION_SHORT: Partial<Record<SplitDimension, string>> = {
  account: 'Account',
  assetClass: 'Asset',
};

/** Icon keyword per dimension; a sector, asset class or account type picks its own icon from its name. */
const DIMENSION_ICON: Partial<Record<SplitDimension, string>> = {
  currency: 'currency',
  institution: 'brokerage',
};

const DIMENSION_NOTE: Partial<Record<SplitDimension, string>> = {
  currency: 'The currency each holding and balance is held in, before conversion.',
  sector: 'Holdings with no sector on record are grouped as Unclassified.',
};

/** Views built from the holdings alone: cash balances are not part of them. */
const HOLDINGS_ONLY: readonly SplitDimension[] = ['sector', 'assetClass'];

export const ALLOCATION_ROW_LIMIT = 5;

/**
 * "Where the money sits": a ring beside one table with value, share and gain,
 * split by whichever view is picked. Colours are data colours and follow the
 * entity, largest first; the 9th entity onwards is a neutral "Other" in the
 * ring. The table lists the largest rows and keeps the rest behind "+N more".
 */
export function AllocationCard({
  splits,
  currency,
  includesCash = false,
  limit = ALLOCATION_ROW_LIMIT,
}: AllocationCardProps) {
  const [picked, setPicked] = useState<SplitDimension | null>(null);
  const [expanded, setExpanded] = useState(false);
  const split = splits.find((candidate) => candidate.dimension === picked) ?? splits[0];

  // Built from the full list of the dimension, so colours do not move when rows fold.
  const scale = useMemo(() => createDataColorScale((split?.rows ?? []).map((row) => row.key)), [split]);

  if (!split) return null;
  const ring = foldRows(split.rows, DATA_SLOT_COUNT);
  const hidden = Math.max(0, split.rows.length - limit);
  const rows = expanded || hidden === 0 ? split.rows : split.rows.slice(0, limit);
  const hasGain = split.rows.some((row) => row.gain != null);
  const holdingsOnly = HOLDINGS_ONLY.includes(split.dimension);
  const note = [
    DIMENSION_NOTE[split.dimension],
    includesCash ? (holdingsOnly ? 'Cash balances are not part of this view.' : 'Cash balances are included.') : null,
    // Rows whose label needs a word of explanation ("Other accounts").
    ...rows.map((row) => row.note ?? null),
    hasGain ? 'Gain is unrealized, since you bought, over the holdings whose cost is known.' : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <OverviewCard
      title="Where the money sits"
      actions={
        splits.length > 1 && (
          <Segmented
            ariaLabel="Split by"
            options={splits.map((candidate) => ({
              value: candidate.dimension,
              label: DIMENSION_SHORT[candidate.dimension] ? (
                <>
                  <span className="sm:hidden">{DIMENSION_SHORT[candidate.dimension]}</span>
                  <span className="hidden sm:inline">{DIMENSION_LABEL[candidate.dimension]}</span>
                </>
              ) : (
                DIMENSION_LABEL[candidate.dimension]
              ),
              ariaLabel: DIMENSION_LABEL[candidate.dimension],
            }))}
            value={split.dimension}
            onChange={(next) => {
              setPicked(next);
              setExpanded(false);
            }}
            className={`${SEGMENTED_TOUCH} ${
              splits.length > 3 ? '[&>button]:px-2 [&>button]:text-xs sm:[&>button]:px-3 sm:[&>button]:text-[13px]' : ''
            }`}
          />
        )
      }
    >
      {split.rows.length === 0 ? (
        <CardNote>Nothing to split yet.</CardNote>
      ) : (
        <>
          <div className="flex min-w-0 flex-col items-center gap-4 md:flex-row md:items-start md:gap-7">
            <div className="shrink-0 md:pt-2" data-testid="allocation-ring">
              <DonutChart
                data={ring.rows.map((row) => ({
                  name: row.label,
                  value: row.value,
                  color: row.key === '__other__' ? dataColorVar('other') : scale.color(row.key),
                }))}
                nameKey="name"
                valueKey="value"
                size={148}
                thickness={14}
                formatValue={(value) => formatMoney(value, currency)}
              />
            </div>
            <table className="w-full min-w-0 table-fixed border-collapse text-[13px]">
              <thead>
                <tr className="text-xs text-cp-muted">
                  <th scope="col" className="pb-1.5 text-left font-medium">
                    {DIMENSION_LABEL[split.dimension]}
                  </th>
                  <th scope="col" className="w-[30%] pb-1.5 text-right font-medium sm:w-[22%]">
                    Value
                  </th>
                  <th scope="col" className="w-14 pb-1.5 text-right font-medium">
                    Share
                  </th>
                  {hasGain && (
                    <th scope="col" className="hidden w-[26%] pb-1.5 text-right font-medium sm:table-cell">
                      Gain
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key} className="border-t border-cp-border">
                    <th scope="row" className="py-2 pr-2 text-left font-normal">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <SectorIcon name={DIMENSION_ICON[split.dimension] ?? row.label} slot={scale.slot(row.key)} />
                        <span className="min-w-0 truncate text-cp-text" title={row.note ?? row.label}>
                          {row.label}
                        </span>
                      </span>
                    </th>
                    <td className="py-2 text-right tabular-nums text-cp-text">{formatMoney(row.value, currency)}</td>
                    <td className="py-2 text-right tabular-nums text-cp-muted">{formatShare(row.percent)}</td>
                    {hasGain && (
                      <td className="hidden py-2 text-right tabular-nums sm:table-cell">
                        {row.gain == null ? (
                          <span className="text-cp-muted">—</span>
                        ) : (
                          <span className={gainLossClass(row.gain)}>
                            {formatSignedMoney(row.gain, currency)}
                            {row.gainPercent != null && (
                              <span className="ml-1.5 text-xs">{formatSignedPercent(row.gainPercent)}</span>
                            )}
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {hidden > 0 && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded((open) => !open)}
              className="inline-flex min-h-10 items-center self-start rounded-md bg-transparent text-[13px] font-medium text-cp-accent hover:underline md:min-h-8"
            >
              {expanded ? 'Show fewer' : `+${hidden} more`}
            </button>
          )}
          {note && <p className="m-0 text-xs leading-5 text-cp-muted">{note}</p>}
        </>
      )}
    </OverviewCard>
  );
}

export default AllocationCard;
