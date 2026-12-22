import { familyRows } from '@/features/marketing/landingContent';
import { Eyebrow, StatusLabel, sectionClass } from '@/features/marketing/publicUi';

/** Family view: not built yet, so the whole section is marked "Coming soon". */
export function FamilySection() {
  return (
    <section
      aria-labelledby="family-title"
      className={`${sectionClass} grid items-center gap-10 pb-20 lg:grid-cols-2 lg:gap-14`}
    >
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Eyebrow>Family dashboard</Eyebrow>
          <StatusLabel status="soon" />
        </div>
        <h2
          id="family-title"
          className="mb-4 text-pretty text-[26px] font-medium leading-tight tracking-[-0.01em] sm:text-[30px]"
        >
          One household. Every account. Every currency. Still private where it matters.
        </h2>
        <p className="m-0 text-base leading-[1.65] text-cp-muted">
          Add your spouse and children, and see total household net worth — investments, cash, and bank
          balances — in a single base currency. Each member keeps their own view, and can mark a
          portfolio private. Compare performance side by side, or track a family goal together.
        </p>
      </div>
      <div className="min-w-0 rounded-cp-md border border-cp-border bg-cp-card p-5 sm:p-7">
        <div className="mb-5 flex items-baseline justify-between gap-3">
          <div>
            <div className="mb-1 text-xs text-cp-muted">Family net worth · CAD</div>
            <div className="text-[30px] font-medium tracking-[-0.015em]">C$789,970</div>
          </div>
          <div className="text-[13px] font-medium text-cp-gain">+2.1% MTD</div>
        </div>
        <div aria-hidden="true" className="mb-6 flex h-2 gap-0.5 overflow-hidden rounded">
          <div className="bg-cp-accent" style={{ flex: 61 }} />
          <div className="bg-cp-accent opacity-55" style={{ flex: 30 }} />
          <div className="bg-cp-accent opacity-25" style={{ flex: 9 }} />
        </div>
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {familyRows.map((member) => (
            <li key={member.name} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="mb-0.5 text-sm font-medium">{member.name}</div>
                <div className="truncate text-xs text-cp-muted">{member.detail}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-sm font-medium">{member.amount}</div>
                <div className="text-xs text-cp-muted">{member.pct}</div>
              </div>
            </li>
          ))}
        </ul>
        <p className="m-0 mt-4 text-[11px] text-cp-muted">Sample data</p>
      </div>
    </section>
  );
}
