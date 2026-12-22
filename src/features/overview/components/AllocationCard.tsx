import { useMemo, useState } from 'react';
import { SectorIcon } from '@/design/EntityIcon';
import { Segmented } from '@/design/Segmented';
import { createDataColorScale, DATA_SLOT_COUNT } from '@/design/dataColors';
import { CardNote, OverviewCard, SEGMENTED_TOUCH } from '@/features/overview/components/OverviewCard';
import { formatMoney, formatShare } from '@/features/overview/overviewFormat';
import { foldRows, type Split, type SplitDimension } from '@/features/overview/overviewModel';

interface AllocationCardProps {
  /** The splits the data supports (`buildSplits`), money already in the display currency. */
  splits: readonly Split[];
  currency: string;
  /** True when chequing / savings balances are part of the numbers. */
  includesCash?: boolean;
}

const DIMENSION_LABEL: Record<SplitDimension, string> = {
  currency: 'Currency',
  institution: 'Institution',
  account: 'Account type',
  sector: 'Sector',
};

/** Icon keyword per dimension; a sector or account type picks its own icon from its name. */
const DIMENSION_ICON: Partial<Record<SplitDimension, string>> = {
  currency: 'currency',
  institution: 'brokerage',
};

const DIMENSION_NOTE: Partial<Record<SplitDimension, string>> = {
  currency: 'The currency each holding and balance is held in, before conversion.',
  sector: 'Holdings with no sector on record are grouped as Unclassified.',
};

/**
 * "Where the money sits": one stacked bar and a legend, split by whichever
 * dimension is picked. Colours are data colours and follow the entity, largest
 * first; the 9th entity onwards folds into a neutral "Other".
 */
export function AllocationCard({ splits, currency, includesCash = false }: AllocationCardProps) {
  const [picked, setPicked] = useState<SplitDimension | null>(null);
  const split = splits.find((candidate) => candidate.dimension === picked) ?? splits[0];

  // Built from the full list of the dimension, so colours do not move when rows fold.
  const scale = useMemo(() => createDataColorScale((split?.rows ?? []).map((row) => row.key)), [split]);

  if (!split) return null;
  const { rows, folded } = foldRows(split.rows, DATA_SLOT_COUNT);
  const note = [
    DIMENSION_NOTE[split.dimension],
    includesCash && split.dimension !== 'sector' ? 'Cash balances are included.' : null,
    // Rows whose label needs a word of explanation ("Other accounts").
    ...rows.map((row) => row.note ?? null),
    folded > 0 ? `Other is ${folded} smaller ${folded === 1 ? 'group' : 'groups'}.` : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <OverviewCard title="Where the money sits">
      {splits.length > 1 && (
        <Segmented
          ariaLabel="Split by"
          options={splits.map((candidate) => ({
            value: candidate.dimension,
            // "Account type" is "Account" on a phone, so all four fit without scrolling the control.
            label:
              candidate.dimension === 'account' ? (
                <>
                  Account<span className="hidden sm:inline"> type</span>
                </>
              ) : (
                DIMENSION_LABEL[candidate.dimension]
              ),
            ariaLabel: DIMENSION_LABEL[candidate.dimension],
          }))}
          value={split.dimension}
          onChange={setPicked}
          className={`self-start ${SEGMENTED_TOUCH} ${
            splits.length > 3 ? '[&>button]:px-2 [&>button]:text-xs sm:[&>button]:px-3 sm:[&>button]:text-[13px]' : ''
          }`}
        />
      )}

      {rows.length === 0 ? (
        <CardNote>Nothing to split yet.</CardNote>
      ) : (
        <>
          <div aria-hidden="true" className="flex h-7 gap-0.5 overflow-hidden rounded-md">
            {rows.map((row) => (
              <span
                key={row.key}
                data-chart-mark
                title={`${row.label}: ${formatShare(row.percent)}`}
                style={{ width: `${row.percent}%`, background: scale.color(row.key) }}
              />
            ))}
          </div>
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((row) => (
              <li
                key={row.key}
                className="flex min-w-0 items-center gap-2.5 border-b border-cp-border py-2.5 text-[13px] last:border-b-0"
              >
                <SectorIcon name={DIMENSION_ICON[split.dimension] ?? row.label} slot={scale.slot(row.key)} />
                <span className="min-w-0 flex-1 truncate text-cp-text" title={row.note}>
                  {row.label}
                </span>
                <span className="shrink-0 tabular-nums text-cp-muted">{formatMoney(row.value, currency)}</span>
                <span className="w-12 shrink-0 text-right font-medium tabular-nums text-cp-text">
                  {formatShare(row.percent)}
                </span>
              </li>
            ))}
          </ul>
          {note && <p className="m-0 text-[13px] leading-5 text-cp-muted">{note}</p>}
        </>
      )}
    </OverviewCard>
  );
}

export default AllocationCard;
