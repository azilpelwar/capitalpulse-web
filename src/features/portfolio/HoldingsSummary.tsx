import { AppIcon } from '@/design/Icons';
import type { HoldingsSummaryData } from '@/features/portfolio/holdingsModel';
import { percent, signedMoney, wholeMoney, signedPercent, toneClass } from '@/features/portfolio/holdingsFormat';

interface HoldingsSummaryProps {
  summary: HoldingsSummaryData;
  /** Number of holdings before filtering. */
  totalCount: number;
  currency: string;
  isLoading?: boolean;
}

const tile = 'min-w-0 rounded-cp-md border border-cp-border bg-cp-card p-4';
const label = 'text-xs font-medium text-cp-muted';
const sub = 'mt-0.5 truncate text-xs text-cp-muted';

/** Summary strip for the holdings on screen. Leads with one number: their value. */
export function HoldingsSummary({ summary, totalCount, currency, isLoading = false }: HoldingsSummaryProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy="true" aria-label="Loading summary">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`${tile} ${i === 0 ? 'col-span-2 lg:col-span-1' : ''}`}>
            <div className="h-3 w-20 animate-pulse rounded bg-cp-border" />
            <div className="mt-3 h-6 w-28 animate-pulse rounded bg-cp-border" />
          </div>
        ))}
      </div>
    );
  }

  const filtered = summary.count !== totalCount;
  const day = summary.dayChangeBase;

  return (
    <section aria-label="Summary of the holdings shown" className={`grid grid-cols-2 gap-3 ${day === null ? 'lg:grid-cols-[1.4fr_1fr_1fr]' : 'lg:grid-cols-[1.4fr_1fr_1fr_1fr]'}`}>
      <div className={`${tile} col-span-2 lg:col-span-1`} data-testid="holdings-value-shown">
        <div className={label}>Value shown</div>
        <div className="mt-1 truncate text-[28px] font-medium leading-9 tracking-tight text-cp-text tabular-nums">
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
        <div className={`mt-1 truncate text-lg font-medium tabular-nums ${toneClass(summary.gainBase)}`}>
          {signedMoney(summary.gainBase, currency)}
        </div>
        <div className={sub}>{signedPercent(summary.gainPercent)} over cost</div>
      </div>

      <div className={`${tile} ${day === null ? '' : 'col-span-2 lg:col-span-1'}`} data-testid="holdings-biggest">
        <div className={label}>Biggest position</div>
        <div className="mt-1 truncate text-lg font-medium text-cp-text tabular-nums">
          {summary.biggest ? `${summary.biggest.symbol} ${percent(summary.biggest.share)}` : 'None'}
        </div>
        <div className={sub}>
          {summary.count > 1
            ? `Top ${Math.min(5, summary.count)} make up ${percent(summary.topFiveShare)} of everything`
            : 'Share of everything you hold'}
        </div>
      </div>
    </section>
  );
}
