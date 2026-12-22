import { Sparkline, sparklineChange } from '@/design/charts';
import { NO_LINE_REASON, type HoldingSparkline } from '@/hooks/usePortfolioSparklines';

interface PriceLineProps {
  line: HoldingSparkline;
  width?: number;
  height?: number;
  /** Print the change next to the line ("+4.2%"), where there is room for it. */
  withPercent?: boolean;
  className?: string;
}

const toneOf = { up: 'text-cp-gain', down: 'text-cp-loss', flat: 'text-cp-muted' } as const;

/**
 * The price line of one holding over the last days, or a dash that says why
 * there is none. Shared by the Holdings rows and the Overview lists.
 */
export function PriceLine({ line, width = 80, height = 24, withPercent = false, className = '' }: PriceLineProps) {
  if (line.status === 'loading') {
    return <span aria-hidden="true" data-price-line="loading" className={`inline-block ${className}`} style={{ width, height }} />;
  }
  if (line.status === 'none') {
    const reason = NO_LINE_REASON[line.reason];
    return (
      <span data-price-line="none" title={reason} className={`inline-flex cursor-help items-center text-cp-muted ${className}`}>
        <span aria-hidden="true">–</span>
        <span className="sr-only">{reason}</span>
      </span>
    );
  }
  const period = `${line.days} days`;
  const change = sparklineChange(line.closes);
  return (
    <span data-price-line="ready" className={`inline-flex min-w-0 items-center gap-2 ${className}`}>
      <Sparkline values={line.closes} period={period} width={width} height={height} />
      {withPercent && change.percent !== null && (
        <span aria-hidden="true" className={`shrink-0 text-xs tabular-nums ${toneOf[change.direction]}`}>
          {change.direction === 'flat' ? '' : change.percent > 0 ? '+' : '-'}
          {Math.abs(change.percent).toFixed(1)}%
        </span>
      )}
    </span>
  );
}
