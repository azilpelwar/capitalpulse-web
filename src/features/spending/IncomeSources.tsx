import { displayMerchant, formatMoney } from '@/features/spending/format';
import { percent } from '@/features/spending/overviewMath';
import type { SpendingReview } from '@/features/spending/periodContract';
import { SectionCard } from '@/features/spending/SectionCard';

const LIMIT = 6;

/** Who paid the user in these dates. Absent when nobody did. */
export function IncomeSources({ review, onOpen }: { review: SpendingReview; onOpen: (merchantKey: string, label: string) => void }) {
  const { incomeSources: sources, currency } = review;
  if (sources.length === 0) return null;
  const total = sources.reduce((sum, s) => sum + s.total, 0);
  const rest = sources.slice(LIMIT);
  const money = (n: number) => formatMoney(n, currency, { whole: true });
  return (
    <SectionCard title="Where your money came from" testId="income-sources">
      <ul className="m-0 list-none divide-y divide-cp-border p-0">
        {sources.slice(0, LIMIT).map((source) => (
          <li key={source.key}>
            <button
              type="button"
              title="See the transactions"
              onClick={() => onOpen(source.key, source.name)}
              className="flex min-h-11 w-full items-center gap-3 rounded-lg px-1 text-left text-sm text-cp-text hover:bg-cp-canvas"
            >
              <span className="min-w-0 flex-1 truncate">{displayMerchant(source.name)}</span>
              <span className="shrink-0 text-cp-muted tabular-nums">{percent(source.total, total)}</span>
              <span className="shrink-0 font-medium tabular-nums">{money(source.total)}</span>
            </button>
          </li>
        ))}
        {rest.length > 0 ? (
          <li className="flex min-h-11 items-center gap-3 px-1 text-sm text-cp-muted">
            <span className="flex-1">{rest.length === 1 ? '1 other' : `${rest.length} others`}</span>
            <span className="tabular-nums">{money(rest.reduce((sum, s) => sum + s.total, 0))}</span>
          </li>
        ) : null}
      </ul>
      <p className="m-0 mt-2 text-[13px] text-cp-muted">What reached your bank, so pay is after tax. Refunds and moves between your own accounts aren&apos;t counted.</p>
    </SectionCard>
  );
}
