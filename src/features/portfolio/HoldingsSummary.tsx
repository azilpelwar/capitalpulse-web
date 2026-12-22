import { AppIcon } from '@/design/Icons';
import type { HoldingsSummaryData } from '@/features/portfolio/holdingsModel';
import { costUnknownNote, percent, signedMoney, wholeMoney, signedPercent, toneClass } from '@/features/portfolio/holdingsFormat';
import { COST_UNKNOWN, COST_UNKNOWN_HINT } from '@/features/portfolio/holdingsRowText';

interface HoldingsSummaryProps {
  summary: HoldingsSummaryData;
  /** Number of holdings before filtering. */
  totalCount: number;
  currency: string;
  isLoading?: boolean;
}

const strip = 'grid grid-cols-2 overflow-hidden rounded-cp-md border border-cp-border bg-cp-card';
// Hairlines between the cells: the strip is one card, not four.
const tile = 'min-w-0 border-cp-border px-4 py-3 [&:not(:first-child)]:border-t lg:[&:not(:first-child)]:border-l lg:[&:not(:first-child)]:border-t-0';
const label = 'text-xs font-medium text-cp-muted';
const sub = 'mt-0.5 truncate text-xs text-cp-muted';

/** One slim strip for the holdings on screen: their value, today, the gain and the biggest position. */
export function HoldingsSummary({ summary, totalCount, currency, isLoading = false }: HoldingsSummaryProps) {
  if (isLoading) {
    return (
      <div className={`${strip} lg:grid-cols-4`} aria-busy="true" aria-label="Loading summary">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`${tile} ${i === 0 ? 'col-span-2 lg:col-span-1' : ''}`}>
            <div className="h-3 w-20 animate-pulse rounded bg-cp-border" />
            <div className="mt-2 h-5 w-28 animate-pulse rounded bg-cp-border" />
          </div>
        ))}
      </div>
    );
  }

  const filtered = summary.count !== totalCount;
  const day = summary.dayChangeBase;
  const allUnknown = summary.count > 0 && summary.costUnknown >= summary.count;

  return (
    <section aria-label="Summary of the holdings shown" className={`${strip} ${day === null ? 'lg:grid-cols-[1.4fr_1fr_1fr]' : 'lg:grid-cols-[1.4fr_1fr_1fr_1fr]'}`}>
      <div className={`${tile} col-span-2 lg:col-span-1`} data-testid="holdings-value-shown">
        <div className={label}>Value shown</div>
        <div className="mt-0.5 truncate text-[22px] font-medium leading-7 tracking-tight text-cp-text tabular-nums">
          {wholeMoney(summary.valueBase, currency)}
        </div>
        <div className={sub}>
          {filtered
            ? `${summary.count} of ${totalCount} holdings · ${percent(summary.share)} of everything`
            : `All ${totalCount} holding${totalCount === 1 ? '' : 's'} in ${summary.accounts} account${summary.accounts === 1 ? '' : 's'}`}
        </div>
      </div>

      {day !== null && (
        <div className={tile}>
          <div className={label}>Today</div>
          <div className={`mt-1 flex items-center gap-1 truncate text-lg font-medium tabular-nums ${toneClass(day)}`}>
            {day !== 0 && <AppIcon name={day > 0 ? 'arrowUp' : 'arrowDown'} size={14} color="currentColor" />}
            <span className="truncate">{wholeMoney(Math.abs(day), currency)}</span>
          </div>
          <div className={sub}>
            {summary.up} up · {summary.down} down{summary.flat > 0 ? ` · ${summary.flat} flat` : ''}
          </div>
        </div>
      )}

      <div className={tile}>
        <div className={label}>{filtered ? 'Gain on these' : 'Gain'}</div>
        {allUnknown ? (
          <div className="mt-1 truncate text-lg font-medium text-cp-muted" title={COST_UNKNOWN_HINT}>
            {COST_UNKNOWN}
          </div>
        ) : (
          <div className={`mt-1 truncate text-lg font-medium tabular-nums ${toneClass(summary.gainBase)}`}>
            {signedMoney(summary.gainBase, currency)}
          </div>
        )}
        <div className={`${sub} !whitespace-normal`} data-testid="holdings-gain-note">
          {allUnknown
            ? 'No cost on record for these holdings'
            : [
                summary.gainPercent !== null ? `${signedPercent(summary.gainPercent)} over cost` : null,
                summary.costUnknown > 0 ? costUnknownNote(summary.costUnknown) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
        </div>
      </div>

      <div className={`${tile} ${day === null ? '' : 'col-span-2 lg:col-span-1'}`} data-testid="holdings-biggest">
        <div className={label}>Biggest position</div>
        <div className="mt-1 flex min-w-0 items-baseline gap-1.5 text-lg font-medium text-cp-text tabular-nums">
          {summary.biggest ? (
            <>
              <span className="min-w-0 truncate" title={summary.biggest.title}>
                {summary.biggest.title}
              </span>
              <span className="shrink-0">{percent(summary.biggest.share)}</span>
            </>
          ) : (
            'None'
          )}
        </div>
        <div className={sub}>
          {summary.topCount > 1
            ? `Top ${summary.topCount} make up ${percent(summary.topFiveShare)} of everything`
            : 'Share of everything you hold'}
        </div>
      </div>
    </section>
  );
}
