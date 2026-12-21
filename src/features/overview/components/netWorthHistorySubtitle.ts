import type { NetWorthHistory, NetWorthPointSource } from '@/types/analytics';
import { formatDisplayDate } from '@/utils/date';

function pointSource(point: NetWorthHistory['points'][number]): NetWorthPointSource {
  return point.source ?? (point.estimated ? 'estimated' : 'actual');
}

/** Says which parts of the line are real, rebuilt from transactions, or estimated. */
export function historySubtitle(history: NetWorthHistory): string {
  const sources = history.points.map(pointSource);
  const hasEstimated = sources.includes('estimated');
  const hasRebuilt = sources.includes('rebuilt');
  if (!hasEstimated && !hasRebuilt) return 'Portfolio value over time';
  if (!hasEstimated) return 'Rebuilt from your transactions, then actual nightly values';

  const firstReal = history.points.find((point) => pointSource(point) !== 'estimated');
  if (!firstReal) return "Estimated: today's holdings at past prices";
  const then =
    pointSource(firstReal) === 'rebuilt' ? 'rebuilt from your transactions' : 'actual nightly values';
  return `Estimated (today's holdings at past prices) until ${formatDisplayDate(firstReal.date)}, then ${then}`;
}
