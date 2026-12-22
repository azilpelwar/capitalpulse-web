import { connectsToMore } from '@/features/marketing/landingContent';
import { ConnectsToList, Eyebrow, sectionClass } from '@/features/marketing/publicUi';

/** Row of institution logos and names in a quiet style. See the trademark note in the footer. */
export function ConnectsTo() {
  return (
    <section aria-label="Connects to" className={sectionClass}>
      <div className="flex flex-col gap-4 border-y border-cp-border py-5 lg:flex-row lg:items-center lg:justify-between lg:gap-5">
        <Eyebrow className="shrink-0">Connects to</Eyebrow>
        <ConnectsToList />
        <span className="shrink-0 whitespace-nowrap text-[13px] text-cp-muted">{connectsToMore}</span>
      </div>
    </section>
  );
}
