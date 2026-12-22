import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Treemap, type TreemapItem } from '@/design/charts';
import { Segmented } from '@/design/Segmented';
import { CardNote, OverviewCard, SEGMENTED_TOUCH } from '@/features/overview/components/OverviewCard';
import {
  formatMoney,
  formatShare,
  formatSignedMoney,
  formatSignedPercent,
} from '@/features/overview/overviewFormat';
import { mapTileCount, moveOf, type Move, type MoverPeriod, type Position } from '@/features/overview/overviewModel';
import { holdingsHref } from '@/features/overview/overviewInsights';
import { useElementWidth } from '@/hooks/useElementWidth';
import { useMediaQuery } from '@/hooks/useMediaQuery';

interface HoldingsMapProps {
  /** Positions (securities) in the display currency, largest first. */
  positions: readonly Position[];
  currency: string;
  /**
   * How many holdings (one per account) the positions add up. When it differs
   * from the number of positions the card says so, since the map draws securities.
   */
  holdingsCount?: number;
  /** Fixed number of boxes. By default as many as stay legible at the map's width. */
  maxTiles?: number;
  /** Set by `HoldingsCard`, which owns the period switch. */
  period?: MoverPeriod;
  /** The one-month move of a position, for the "1M" period. */
  monthOf?: (position: Position) => Move | null;
  /** Without a card around it: `HoldingsCard` shows it under its own switches. */
  embedded?: boolean;
}

/** The map is taller where it has a wide card to itself beside it, so more boxes stay legible. */
const MAP_HEIGHT = { phone: 360, wide: 400, embedded: 300 } as const;
const WIDE_SCREEN = '(min-width: 1024px)';

/** |percent| where the tint steps up, per period. */
const CHANGE_STEPS: Record<MoverPeriod, readonly [number, number]> = { today: [1, 3], month: [4, 10], all: [10, 30] };
const PERIOD_WORDS: Record<MoverPeriod, { hint: string; tooltip: string }> = {
  today: { hint: 'today', tooltip: 'today' },
  month: { hint: 'over the last month', tooltip: 'in a month' },
  all: { hint: 'since you bought it', tooltip: 'since bought' },
};
/** Same strengths as the Treemap's gain / loss tints, lightest first. */
const LEGEND_STRENGTHS = [18, 34, 54] as const;

const swatch = (color: string, strength: number) => `color-mix(in srgb, ${color} ${strength}%, var(--cp-card))`;

/**
 * Holdings map: box size is the security's share of the investments, colour is
 * its move (today, or since it was bought). Tap or hover a box for the detail.
 *
 * It draws as many of the largest securities as stay legible at its width.
 * The rest is one line under the map with its count and share, and a link to
 * the full list. The same security in several accounts is one box, so the
 * line also says how many holdings the boxes stand for.
 */
export function HoldingsMap({ positions, currency, holdingsCount, maxTiles, period: givenPeriod, monthOf, embedded = false }: HoldingsMapProps) {
  const hasToday = positions.some((position) => position.dayChangePercent != null);
  const [picked, setPicked] = useState<MoverPeriod | null>(null);
  const period: MoverPeriod = givenPeriod ?? picked ?? (hasToday ? 'today' : 'all');
  const mapRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(mapRef);
  const wide = useMediaQuery(WIDE_SCREEN, false);
  const height = embedded ? MAP_HEIGHT.embedded : wide ? MAP_HEIGHT.wide : MAP_HEIGHT.phone;

  const shown = positions.filter((position) => position.value > 0);
  const tileCount = mapTileCount(
    shown.map((position) => position.value),
    width,
    height,
    maxTiles,
  );
  const head = shown.slice(0, tileCount);
  const rest = shown.slice(tileCount);
  const restShare = rest.reduce((sum, position) => sum + position.share, 0);
  const restValue = rest.reduce((sum, position) => sum + position.value, 0);
  const holdings = holdingsCount ?? positions.reduce((sum, position) => sum + (position.lots ?? 1), 0);
  const merged = holdings !== positions.length;

  // Not memoised: the labels hold money and must follow "hide amounts".
  const items: TreemapItem[] = head.map((position) => {
    const { percent, amount } = moveOf(position, period, monthOf);
    const costUnknown = period === 'all' && position.costKnown === false;
    const accounts = position.lots ?? 1;
    return {
      id: position.id,
      value: position.value,
      label: position.title ?? position.symbol,
      sublabel:
        percent == null ? formatShare(position.share) : `${formatShare(position.share)} · ${formatSignedPercent(percent)}`,
      sublabelShort: formatShare(position.share),
      tone: percent == null ? { kind: 'neutral' } : { kind: 'change', percent },
      logoUrl: position.logoUrl,
      tooltip: (
        <>
          {position.name && position.name !== (position.title ?? position.symbol) && (
            <span className="block truncate">{position.name}</span>
          )}
          <span className="block tabular-nums">
            {formatMoney(position.value, currency)}
            {costUnknown
              ? ' · Cost unknown'
              : amount != null &&
                ` · ${formatSignedMoney(amount, currency)} ${PERIOD_WORDS[period].tooltip}`}
          </span>
          {accounts > 1 && <span className="block">In {accounts} accounts</span>}
        </>
      ),
    };
  });

  const allLink = (
    <Link
      to={holdingsHref()}
      className="inline-flex min-h-10 items-center rounded-md font-medium text-cp-accent hover:underline"
    >
      {holdings === 1 ? 'See the holding' : `See all ${holdings} holdings`}
    </Link>
  );

  const [low, high] = CHANGE_STEPS[period];

  const hint = `Box size is the share of your investments. Colour is the move ${PERIOD_WORDS[period].hint}.${
    merged ? ' A security held in several accounts is one box.' : ''
  }`;
  const body = (
    <>
      {items.length === 0 ? (
        <CardNote>No holdings to map yet.</CardNote>
      ) : (
        <>
          <div ref={mapRef} className="min-w-0">
            <Treemap
              ariaLabel="Holdings by share of investments"
              items={items}
              height={height}
              changeSteps={[low, high]}
            />
          </div>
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
            <span className="ml-auto whitespace-nowrap [@media(hover:hover)]:hidden">Tap a box for detail</span>
          </div>
          {/* What the boxes leave out, as one line: never a box that outweighs the real ones. */}
          <p
            data-testid="map-summary"
            className="m-0 flex flex-wrap items-center gap-x-3 border-t border-cp-border pt-2 text-[13px] leading-5 text-cp-muted"
          >
            <span className="min-w-0 flex-1 basis-56">
              {rest.length > 0 ? (
                <>
                  The {head.length} largest of {shown.length} securities are drawn. The other {rest.length}{' '}
                  {rest.length === 1 ? 'is' : 'are'} {formatShare(restShare)} of your investments (
                  {formatMoney(restValue, currency)}).
                </>
              ) : shown.length === 1 ? (
                'Your one security is drawn.'
              ) : (
                `All ${shown.length} securities are drawn.`
              )}
              {merged && ` They are held as ${holdings} holdings across your accounts.`}
            </span>
            {allLink}
          </p>
        </>
      )}
    </>
  );
  if (embedded) {
    return (
      <>
        <p className="m-0 -mt-1.5 text-xs leading-5 text-cp-muted">{hint}</p>
        {body}
      </>
    );
  }

  return (
    <OverviewCard
      title="Holdings map"
      hint={hint}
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
      {body}
    </OverviewCard>
  );
}

export default HoldingsMap;
