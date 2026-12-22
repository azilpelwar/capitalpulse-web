import { useMemo, useState } from 'react';
import { Treemap, type TreemapItem, type TreemapTone } from '@/design/charts';
import { SectorIcon } from '@/design/EntityIcon';
import { Segmented, type SegmentedOption } from '@/design/Segmented';
import { UNCLASSIFIED_LABEL, type HoldingRow } from '@/features/portfolio/holdingsModel';
import { percent, signedMoney, signedPercent, wholeMoney } from '@/features/portfolio/holdingsFormat';
import { HoldingCard, type RowContext } from '@/features/portfolio/HoldingRowViews';

type ColourBy = 'gain' | 'today' | 'sector';

interface HoldingsMapProps {
  rows: readonly HoldingRow[];
  ctx: RowContext;
  hasSectors: boolean;
  height?: number;
  /** Fixed width; by default the map fills its container. */
  width?: number;
}

/**
 * Treemap of the holdings shown: area by value, colour by gain, today's change
 * or sector. Hover, focus or tap a tile for its numbers; tapping also opens the
 * holding underneath, with its edit and delete actions.
 */
export function HoldingsMap({ rows, ctx, hasSectors, height = 380, width }: HoldingsMapProps) {
  const [colourBy, setColourBy] = useState<ColourBy>('gain');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const options: SegmentedOption<ColourBy>[] = [
    { value: 'gain', label: 'Gain' },
    ...(ctx.showToday ? [{ value: 'today' as const, label: 'Today' }] : []),
    ...(hasSectors ? [{ value: 'sector' as const, label: 'Sector' }] : []),
  ];
  const mode: ColourBy = options.some((option) => option.value === colourBy) ? colourBy : 'gain';

  const items = useMemo<TreemapItem[]>(
    () =>
      rows
        .filter((row) => row.valueBase > 0)
        .map((row) => {
          const tone: TreemapTone =
            mode === 'sector'
              ? row.sector
                ? { kind: 'data', slot: ctx.sectorScale.slot(row.sector) }
                : { kind: 'data', slot: 'other' }
              : mode === 'today'
                ? row.dayPercent === null
                  ? { kind: 'neutral' }
                  : { kind: 'change', percent: row.dayPercent }
                : row.gainPercent === null
                  ? { kind: 'neutral' }
                  : { kind: 'change', percent: row.gainPercent };
          return {
            id: row.id,
            value: row.valueBase,
            label: row.title,
            sublabel: wholeMoney(row.valueBase, ctx.currency),
            tone,
            logoUrl: row.holding.logoUrl,
            tooltip: (
              <>
                {row.subtitle && <div className="truncate">{row.subtitle}</div>}
                <div className="truncate">{row.account.label}</div>
                <div>
                  {percent(row.share)} of total ·{' '}
                  {row.gainBase === null
                    ? 'cost unknown'
                    : `gain ${signedMoney(row.gainBase, ctx.currency)}${
                        row.gainPercent === null ? '' : ` (${signedPercent(row.gainPercent)})`
                      }`}
                </div>
                {ctx.showToday && row.dayPercent !== null && <div>Today {signedPercent(row.dayPercent)}</div>}
                {hasSectors && <div>{row.sector ?? UNCLASSIFIED_LABEL}</div>}
              </>
            ),
          };
        }),
    // The sublabel and tooltip hold masked money, so rebuild on every render input that changes them.
    [rows, mode, ctx.currency, ctx.sectorScale, ctx.showToday, hasSectors],
  );

  const selected = rows.find((row) => row.id === selectedId) ?? null;
  const legendSectors = useMemo(() => {
    const seen = new Map<string, string>();
    for (const row of rows) if (row.sector && !seen.has(row.sectorKey)) seen.set(row.sectorKey, row.sector);
    return [...seen.values()];
  }, [rows]);

  return (
    <section aria-label="Holdings map" className="min-w-0 rounded-cp-md border border-cp-border bg-cp-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="m-0 min-w-0 text-[13px] text-cp-muted">
          Area is value.{' '}
          {mode === 'sector'
            ? 'Colour is the sector.'
            : mode === 'today'
              ? 'Colour is today’s gain or loss.'
              : 'Colour is gain or loss over cost.'}{' '}
          Tap a tile for details.
        </p>
        {options.length > 1 && (
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 text-xs font-medium text-cp-muted">Colour by</span>
            <Segmented
              ariaLabel="Colour by"
              options={options}
              value={mode}
              onChange={setColourBy}
              className="[&>button]:min-h-10 md:[&>button]:min-h-8"
            />
          </div>
        )}
      </div>

      <Treemap
        ariaLabel="Holdings by value"
        items={items}
        height={height}
        width={width}
        changeSteps={mode === 'today' ? [1, 3] : [5, 20]}
        onSelect={(item) => setSelectedId(item.id)}
      />

      {mode === 'sector' ? (
        <ul className="m-0 mt-3 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-xs text-cp-muted">
          {legendSectors.map((sector) => (
            <li key={sector} className="inline-flex items-center gap-1.5">
              <SectorIcon name={sector} slot={ctx.sectorScale.slot(sector)} size="sm" />
              {sector}
            </li>
          ))}
          {rows.some((row) => row.sector === null) && (
            <li className="inline-flex items-center gap-1.5">
              <SectorIcon name={UNCLASSIFIED_LABEL} slot="other" size="sm" />
              {UNCLASSIFIED_LABEL}
            </li>
          )}
        </ul>
      ) : (
        <ul className="m-0 mt-3 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-xs text-cp-muted">
          <li className="inline-flex items-center gap-1.5">
            <i aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-cp-gain" /> Gain
          </li>
          <li className="inline-flex items-center gap-1.5">
            <i aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-cp-loss" /> Loss
          </li>
          <li>Stronger colour means a bigger move.</li>
        </ul>
      )}

      <div className="mt-3 border-t border-cp-border pt-1" aria-live="polite">
        {selected ? (
          <HoldingCard row={selected} ctx={{ ...ctx, groupBy: 'none' }} />
        ) : (
          <p className="m-0 px-1 py-3 text-[13px] text-cp-muted">
            Select a tile to see the holding here, with its edit and delete actions.
          </p>
        )}
      </div>
    </section>
  );
}
