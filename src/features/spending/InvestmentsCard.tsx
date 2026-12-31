import { formatMoney, formatShortDate } from '@/features/spending/format';
import type { InvestmentReview } from '@/features/spending/periodContract';
import { SectionCard } from '@/features/spending/SectionCard';
import { formatRange } from '@/features/spending/spendingView';

const names = (list: readonly string[]) => (list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

interface Step {
  label: string;
  value: number;
  color: string;
}

/** How the investments moved in these dates, as far as it is known. */
export function InvestmentsCard({ data, from, someHidden }: { data: InvestmentReview; from: string; someHidden: boolean }) {
  const { currency, start, end, change, priceChange, cashChange } = data;
  const money = (n: number, signed = false) => formatMoney(n, currency, { whole: true, signed });
  const net = data.bought - data.sold;

  const steps: Step[] =
    start && end && priceChange !== null
      ? [
          { label: net < 0 ? 'Sold minus bought' : 'Bought minus sold', value: net, color: 'var(--cp-data-2)' },
          ...(Math.abs(cashChange) >= 1 ? [{ label: 'Cash at brokers', value: cashChange, color: 'var(--cp-data-1)' }] : []),
          { label: 'Prices and exchange rates', value: priceChange, color: priceChange < 0 ? 'var(--cp-loss)' : 'var(--cp-gain)' },
        ]
      : [];
  const largest = Math.max(1, ...steps.map((s) => Math.abs(s.value)));

  return (
    <SectionCard title="Your investments" testId="investments-card">
      {change !== null && start && end ? (
        <>
          <p className="m-0 text-[22px] font-medium leading-tight tracking-tight text-cp-text tabular-nums" data-testid="investments-change">
            {money(change, true)}
          </p>
          <p className="m-0 mt-0.5 text-[13px] text-cp-muted">
            {money(start.value)} on {formatRange(start.date, start.date)}, {money(end.value)} on {formatRange(end.date, end.date)}
          </p>
        </>
      ) : (
        <p className="m-0 text-sm text-cp-muted">The value of your investments isn&apos;t known at both ends of these dates, so the change can&apos;t be shown.</p>
      )}
      {steps.length > 0 ? (
        <div className="mt-3" data-testid="investments-steps">
          <p className="m-0 text-[13px] text-cp-muted">What changed it</p>
          <ul className="m-0 mt-1.5 list-none space-y-2.5 p-0">
            {steps.map((step) => (
              <li key={step.label}>
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-cp-text">{step.label}</span>
                  <span className="font-medium text-cp-text tabular-nums">{money(step.value, true)}</span>
                </span>
                {/* From the middle: right added to the value, left took from it. */}
                <span aria-hidden="true" className="relative mt-1 block h-2 rounded bg-cp-canvas">
                  <span
                    className="absolute inset-y-0 rounded-sm"
                    style={{
                      width: `${(Math.abs(step.value) / largest) * 50}%`,
                      background: step.color,
                      ...(step.value < 0 ? { right: '50%' } : { left: '50%' }),
                    }}
                  />
                  <span className="absolute inset-y-0 left-1/2 w-px bg-cp-border" />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <dl className="m-0 mt-3 grid grid-cols-[1fr_auto] gap-y-1 border-t border-cp-border pt-3 text-sm">
        {[
          ['Bought', data.bought],
          ['Sold', data.sold],
          ['Dividends and interest', data.income],
        ].map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-cp-muted">{label}</dt>
            <dd className="m-0 text-right font-medium text-cp-text tabular-nums">{money(Number(value))}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 space-y-1.5 text-[13px] text-cp-muted">
        {data.unknownSources.length > 0 ? (
          <p className="m-0" data-testid="investments-unknown">
            Trades back to {formatShortDate(from)} aren&apos;t known for {names(data.unknownSources)}. {change !== null ? 'Earlier values assume the shares held today, so how much came from prices can’t be told.' : ''}{' '}
            Trades there may be missing above.
          </p>
        ) : null}
        {data.missingRates.length > 0 ? <p className="m-0">No exchange rate for some amounts in {names(data.missingRates)}. They are left out.</p> : null}
        <p className="m-0">
          Investments only: bank balances and debts aren&apos;t included.{someHidden ? ' This card always covers all your investment accounts.' : ''}
        </p>
      </div>
    </SectionCard>
  );
}
