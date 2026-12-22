import { useId } from 'react';
import type { LandingChromeProps } from '@/features/marketing/sections/types';
import { faqs } from '@/features/marketing/landingContent';

type FaqProps = Pick<LandingChromeProps, 'openFaqIndex' | 'setOpenFaqIndex'>;

export function Faq({ openFaqIndex, setOpenFaqIndex }: FaqProps) {
  const baseId = useId();
  return (
    <section aria-labelledby="faq-title" className="mx-auto w-full max-w-[760px] px-4 pb-20 sm:px-8">
      <h2 id="faq-title" className="mb-2.5 text-[26px] font-medium tracking-[-0.01em] sm:text-[30px]">
        Frequently asked questions
      </h2>
      <p className="mb-7 mt-0 text-[15px] leading-[1.6] text-cp-muted">
        Security, brokers, currencies, and how CapitalPulse works.
      </p>
      <div className="border-b border-cp-border">
        {faqs.map((faq, index) => {
          const isOpen = openFaqIndex === index;
          const panelId = `${baseId}-panel-${index}`;
          const buttonId = `${baseId}-button-${index}`;
          return (
            <div key={faq.question} className="border-t border-cp-border">
              <h3 className="m-0">
                <button
                  type="button"
                  id={buttonId}
                  onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-4 border-0 bg-transparent px-0 py-3 text-left text-[15px] font-medium text-cp-text hover:text-cp-accent"
                >
                  <span>{faq.question}</span>
                  <span
                    aria-hidden="true"
                    className={`shrink-0 text-lg leading-none text-cp-muted transition-transform duration-200 motion-reduce:transition-none ${
                      isOpen ? 'rotate-45' : ''
                    }`}
                  >
                    +
                  </span>
                </button>
              </h3>
              {isOpen && (
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  className="pb-4 pr-8 text-sm leading-[1.65] text-cp-muted"
                >
                  {faq.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
