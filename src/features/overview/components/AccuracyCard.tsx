import { OverviewCard } from '@/features/overview/components/OverviewCard';
import { formatMoney } from '@/features/overview/overviewFormat';
import { useAmountsHidden } from '@/contexts/useAmountsHidden';
import type { AccuracyChecks, AccuracyIssue, AccuracyItem } from '@/types/analytics';

interface AccuracyCardProps {
  /** From the analytics summary. Absent when the backend is older than the checks. */
  accuracy?: AccuracyChecks | null;
  /** Currencies left out of the totals on this page because there is no exchange rate. */
  unconverted?: string[];
  currency: string;
}

/** The issue this page finds by itself: money in a currency it cannot convert. */
function unconvertedIssue(unconverted: string[], currency: string): AccuracyIssue {
  return {
    code: 'unconverted',
    severity: 'high',
    title: 'Amounts left out of the totals',
    detail: `There is no exchange rate to ${currency} for ${unconverted.join(', ')}. Amounts in ${
      unconverted.length === 1 ? 'that currency' : 'those currencies'
    } are not in the totals on this page.`,
    count: unconverted.length,
    amount: null,
    currency: null,
    items: [],
  };
}

function itemLine(item: AccuracyItem): string {
  const money = (value: number | null | undefined) => formatMoney(value, item.currency || 'USD');
  const parts: string[] = [];
  if (item.source) parts.push(item.source);
  if (item.detail) parts.push(item.detail);
  if (item.stored != null && item.computed != null) {
    parts.push(`stored ${money(item.stored)}, units × price ${money(item.computed)}`);
  } else if (item.reported != null && item.counted != null) {
    parts.push(`institution reports ${money(item.reported)}, the app adds up to ${money(item.counted)}`);
  } else if (item.amount != null && item.currency) {
    parts.push(money(item.amount));
  }
  return parts.join(' · ');
}

function IssueRow({ issue }: { issue: AccuracyIssue }) {
  const more = issue.count - issue.items.length;
  return (
    <li className="flex flex-col gap-1 border-t border-cp-border py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-sm font-medium text-cp-text">
          {issue.severity === 'high' && <span className="mr-2 text-cp-loss" aria-hidden="true">●</span>}
          {issue.title}
          {issue.count > 1 && <span className="ml-1.5 font-normal text-cp-muted">({issue.count})</span>}
        </span>
        {issue.amount != null && issue.currency && (
          <span className="text-sm tabular-nums text-cp-text">{formatMoney(issue.amount, issue.currency)}</span>
        )}
      </div>
      <p className="m-0 text-xs leading-5 text-cp-muted">{issue.detail}</p>
      {issue.items.length > 0 && (
        <details className="text-xs leading-5 text-cp-muted">
          <summary className="cursor-pointer select-none text-cp-text">Show which</summary>
          <ul className="m-0 mt-1 list-none p-0">
            {issue.items.map((item, index) => (
              <li key={`${item.label}-${index}`}>
                <span className="text-cp-text">{item.label}</span>
                {itemLine(item) && <> · {itemLine(item)}</>}
              </li>
            ))}
            {more > 0 && <li>and {more} more</li>}
          </ul>
        </details>
      )}
    </li>
  );
}

/**
 * Says when a figure on the page cannot be trusted and why, from the backend's
 * accuracy checks plus what this page had to leave out. Draws nothing when
 * every check passed.
 */
export function AccuracyCard({ accuracy, unconverted = [], currency }: AccuracyCardProps) {
  // Re-render when "hide amounts" flips: amounts here go through formatMoney.
  useAmountsHidden();
  const issues = [
    ...(unconverted.length > 0 ? [unconvertedIssue(unconverted, currency)] : []),
    ...(accuracy?.issues ?? []),
  ];
  const toCheck = issues.filter((issue) => issue.severity !== 'info');
  const leftOut = issues.filter((issue) => issue.severity === 'info');
  const notChecked = accuracy?.notChecked ?? [];
  if (toCheck.length === 0 && leftOut.length === 0 && notChecked.length === 0) return null;

  return (
    <OverviewCard
      title={toCheck.length > 0 ? 'Figures to check' : 'What these figures leave out'}
      hint={
        toCheck.length > 0
          ? 'The app compared its numbers with what your accounts and statements report. These did not hold up.'
          : undefined
      }
    >
      {toCheck.length > 0 && (
        <ul className="m-0 list-none p-0" aria-label="Figures to check">
          {toCheck.map((issue) => <IssueRow key={issue.code} issue={issue} />)}
        </ul>
      )}
      {leftOut.length > 0 && (
        <>
          {toCheck.length > 0 && <h3 className="m-0 text-sm font-medium text-cp-text">What these figures leave out</h3>}
          <ul className="m-0 list-none p-0" aria-label="What these figures leave out">
            {leftOut.map((issue) => <IssueRow key={issue.code} issue={issue} />)}
          </ul>
        </>
      )}
      {notChecked.length > 0 && (
        <p className="m-0 text-xs leading-5 text-cp-muted" role="status">
          {notChecked.length === 1 ? '1 check' : `${notChecked.length} checks`} could not run this time, so a problem of that kind would not show here.
        </p>
      )}
    </OverviewCard>
  );
}

export default AccuracyCard;
