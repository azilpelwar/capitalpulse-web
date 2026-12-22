import { useState } from 'react';
import { Treemap, type TreemapItem } from '@/design/charts';
import { Segmented } from '@/design/Segmented';
import { CardNote, OverviewCard, SEGMENTED_TOUCH } from '@/features/overview/components/OverviewCard';
import {
  formatMoney,
  formatShare,
  formatSignedMoney,
  formatSignedPercent,
} from '@/features/overview/overviewFormat';
import type { MoverPeriod, Position } from '@/features/overview/overviewModel';

interface HoldingsMapProps {
  /** Positions in the display currency, largest first. */
  positions: readonly Position[];
  currency: string;
  /** Largest tiles drawn on their own; the rest become one "+N more" tile. */
  maxTiles?: number;
}

/** |percent| where the tint steps up, per period. */
const CHANGE_STEPS: Record<MoverPeriod, readonly [number, number]> = { today: [1, 3], all: [10, 30] };
/** Same strengths as the Treemap's gain / loss tints, lightest first. */
const LEGEND_STRENGTHS = [18, 34, 54] as const;

const swatch = (color: string, strength: number) => `color-mix(in srgb, ${color} ${strength}%, var(--cp-card))`;

/**
 * Holdings map: box size is the holding's share of the investments, colour is
 * its move (today, or since it was bought). Tap or hover a box for the detail.
 */
export function HoldingsMap({ positions, currency, maxTiles = 24 }: HoldingsMapProps) {
  const hasToday = positions.some((position) => position.dayChangePercent != null);
  const [picked, setPicked] = useState<MoverPeriod | null>(null);
  const period: MoverPeriod = picked ?? (hasToday ? 'today' : 'all');

  const shown = positions.filter((position) => position.value > 0);
  const head = shown.slice(0, maxTiles);
  const rest = shown.slice(maxTiles);

  // Not memoised: the labels hold money and must follow "hide amounts".
  const items: TreemapItem[] = head.map((position) => {
    const percent = period === 'today' ? position.dayChangePercent : position.pnlPercent;
    const amount = period === 'today' ? position.dayChange : position.pnl;
    return {
      id: position.id,
      value: position.value,
      label: position.symbol,
      sublabel:
        percent == null ? formatShare(position.share) : `${formatShare(position.share)} · ${formatSignedPercent(percent)}`,
      tone: percent == null ? { kind: 'neutral' } : { kind: 'change', percent },
      logoUrl: position.logoUrl,
      tooltip: (
        <>
          {position.name && <span className="block truncate">{position.name}</span>}
          <span className="block tabular-nums">
            {formatMoney(position.value, currency)}
            {amount != null && ` · ${formatSignedMoney(amount, currency)} ${period === 'today' ? 'today' : 'since bought'}`}
          </span>
        </>
      ),
    };
  });
  if (rest.length > 0) {
    const restShare = rest.reduce((sum, position) => sum + position.share, 0);
    const restValue = rest.reduce((sum, position) => sum + position.value, 0);
    items.push({
      id: '__more__',
      value: restValue,
      label: `+${rest.length} more`,
      sublabel: formatShare(restShare),
      tone: { kind: 'neutral' },
      tooltip: <span className="block tabular-nums">{formatMoney(restValue, currency)}</span>,
    });
  }

  const [low, high] = CHANGE_STEPS[period];

  return (
    <OverviewCard
      title="Holdings map"
      hint={`Box size is the holding's share of your investments. Colour is its move ${
        period === 'today' ? 'today' : 'since you bought it'
      }.`}
      actions={
        hasToday && (
          <Segmented
            ariaLabel="Colour the map by"
            options={[
              { value: 'today', label: 'Today' },
              { value: 'all', label: 'All time' },
            ]}
            value={period}
            onChange={setPicked}
            className={SEGMENTED_TOUCH}
          />
        )
      }
    >
      {items.length === 0 ? (
        <CardNote>No holdings to map yet.</CardNote>
      ) : (
        <>
          <Treemap ariaLabel="Holdings by share of investments" items={items} height={320} changeSteps={[low, high]} />
          <div className="flex items-center gap-1.5 text-[11px] text-cp-muted" data-testid="map-legend">
            <span>−{high}%</span>
            {[...LEGEND_STRENGTHS].reverse().map((strength) => (
              <span
                key={`loss-${strength}`}
                aria-hidden="true"
                className="h-2 w-[18px] rounded-sm"
                style={{ background: swatch('var(--cp-loss)', strength) }}
              />
            ))}
            {LEGEND_STRENGTHS.map((strength) => (
              <span
                key={`gain-${strength}`}
                aria-hidden="true"
                className="h-2 w-[18px] rounded-sm"
                style={{ background: swatch('var(--cp-gain)', strength) }}
              />
            ))}
            <span>+{high}%</span>
            <span className="ml-auto [@media(hover:hover)]:hidden">Tap a box for detail</span>
          </div>
        </>
      )}
    </OverviewCard>
  );
}

export default HoldingsMap;
