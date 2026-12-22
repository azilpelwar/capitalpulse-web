import { ChatPreview } from '@/features/marketing/previews';
import { Eyebrow, sectionClass } from '@/features/marketing/publicUi';

export function AiSection() {
  return (
    <section
      aria-labelledby="ai-title"
      className={`${sectionClass} grid items-center gap-10 pb-12 lg:grid-cols-2 lg:gap-14`}
    >
      <div className="order-2 min-w-0 rounded-cp-md border border-cp-border bg-cp-card p-5 sm:p-6 lg:order-1">
        <ChatPreview quiet followUps />
        <p className="m-0 mt-4 text-[11px] text-cp-muted">Sample data</p>
      </div>
      <div className="order-1 min-w-0 lg:order-2">
        <Eyebrow className="mb-4">AI that knows your positions</Eyebrow>
        <h2
          id="ai-title"
          className="mb-4 text-pretty text-[26px] font-medium leading-tight tracking-[-0.01em] sm:text-[30px]"
        >
          Ask a question and get an answer from your own numbers.
        </h2>
        <p className="mb-4 mt-0 text-base leading-[1.65] text-cp-muted">
          Every answer is grounded in your actual holdings, account types, and currencies — retrieved
          from your own history rather than generated from a template. Ask why your tech allocation is
          high, what your best performer was, or how your net worth compares with a benchmark.
        </p>
        <p className="m-0 text-sm leading-[1.6] text-cp-muted">
          Charts are computed from your own numbers, and the assistant asks before it saves anything.
          It never places trades, and it&rsquo;s explicit about what it can&rsquo;t calculate — for tax and
          investment decisions, talk to a qualified advisor.
        </p>
      </div>
    </section>
  );
}
