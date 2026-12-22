import { aiCaps, prompts } from '@/features/marketing/landingContent';
import { sectionClass } from '@/features/marketing/publicUi';

export function PromptsAndCaps() {
  return (
    <section aria-label="What you can ask" className={`${sectionClass} pb-20`}>
      <ul className="m-0 mb-10 flex list-none flex-wrap gap-2.5 p-0">
        {prompts.map((prompt) => (
          <li
            key={prompt}
            className="rounded-full border border-cp-border bg-cp-card px-4 py-2 text-[13px] text-cp-muted"
          >
            {prompt}
          </li>
        ))}
      </ul>
      <ul className="m-0 grid list-none gap-x-8 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {aiCaps.map((cap) => (
          <li key={cap.title} className="border-t border-cp-border py-4">
            <div className="mb-1.5 text-[15px] font-medium">{cap.title}</div>
            <p className="m-0 text-sm leading-[1.6] text-cp-muted">{cap.desc}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
