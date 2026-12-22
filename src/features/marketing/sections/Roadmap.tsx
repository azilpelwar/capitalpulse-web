import { Flag } from '@/design/Flag';
import { roadmap } from '@/features/marketing/landingContent';
import { sectionClass } from '@/features/marketing/publicUi';

export function Roadmap() {
  return (
    <section aria-labelledby="roadmap-title" className={`${sectionClass} pb-20`}>
      <h2 id="roadmap-title" className="mb-2.5 text-[26px] font-medium tracking-[-0.01em] sm:text-[30px]">
        Where it&rsquo;s going
      </h2>
      <p className="mb-8 mt-0 max-w-[520px] text-[15px] leading-[1.6] text-cp-muted">
        Built in phases, shipped as each one becomes genuinely useful.
      </p>
      <ul className="m-0 grid list-none gap-5 p-0 md:grid-cols-3">
        {roadmap.map((phase, index) => (
          <li key={phase.title} className="min-w-0 rounded-cp-md border border-cp-border bg-cp-card p-5 sm:p-7">
            <Flag tone={index === 0 ? 'gain' : 'neutral'}>{phase.tag}</Flag>
            <div className="mb-2.5 mt-3.5 text-[17px] font-medium tracking-[-0.01em]">{phase.title}</div>
            <p className="m-0 text-sm leading-[1.6] text-cp-muted">{phase.items}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
