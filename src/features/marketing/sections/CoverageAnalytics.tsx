import { AppIcon } from '@/design/Icons';
import { coverage, metrics } from '@/features/marketing/landingContent';
import { sectionClass } from '@/features/marketing/publicUi';

const CARD = 'min-w-0 rounded-cp-md border border-cp-border bg-cp-card p-5 sm:p-8';

export function CoverageAnalytics() {
  return (
    <section aria-label="Coverage and analytics" className={`${sectionClass} grid gap-5 pb-20 md:grid-cols-2`}>
      <div className={CARD}>
        <h3 className="mb-4 text-xl font-medium tracking-[-0.01em]">Everything you hold, counted</h3>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {coverage.map((item) => (
            <li key={item} className="flex items-start gap-2.5 text-sm leading-[1.55] text-cp-muted">
              <AppIcon name="check" size={16} className="mt-[3px] text-cp-accent" color="currentColor" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className={CARD}>
        <h3 className="mb-1.5 text-xl font-medium tracking-[-0.01em]">Analytics past the balance</h3>
        <p className="mb-4 mt-0 text-[13px] leading-[1.55] text-cp-muted">
          Allocation, concentration and currency exposure, worked out from your own holdings, and your
          net worth set against a market benchmark.
        </p>
        <dl className="m-0">
          {metrics.map((metric) => (
            <div
              key={metric.label}
              className="flex items-center justify-between gap-3 border-b border-cp-border py-3 last:border-b-0"
            >
              <dt className="text-sm text-cp-muted">{metric.label}</dt>
              <dd className={`m-0 text-[15px] font-medium ${metric.isGain ? 'text-cp-gain' : 'text-cp-text'}`}>
                {metric.value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="m-0 mt-2 text-[11px] text-cp-muted">Sample figures</p>
      </div>
    </section>
  );
}
