import { steps } from '@/features/marketing/landingContent';
import { sectionClass } from '@/features/marketing/publicUi';

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-it-works-title" className={`${sectionClass} scroll-mt-6 pb-20`}>
      <h2 id="how-it-works-title" className="mb-8 text-[26px] font-medium tracking-[-0.01em] sm:text-[30px]">
        How it works
      </h2>
      <ol className="m-0 grid list-none gap-x-8 gap-y-6 p-0 md:grid-cols-3">
        {steps.map((step) => (
          <li key={step.n} className="border-t border-cp-border pt-5">
            <div className="mb-3 text-xs font-medium tracking-[0.08em] text-cp-accent">{step.n}</div>
            <div className="mb-2.5 text-lg font-medium tracking-[-0.01em]">{step.title}</div>
            <p className="m-0 text-sm leading-[1.6] text-cp-muted">{step.desc}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
