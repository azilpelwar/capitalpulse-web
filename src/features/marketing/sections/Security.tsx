import { AppIcon, type AppIconName } from '@/design/Icons';
import { sectionClass } from '@/features/marketing/publicUi';

const POINTS: { icon: AppIconName; title: string; text: string }[] = [
  { icon: 'lock', title: 'Read-only, always', text: 'CapitalPulse can see balances, holdings and transactions. It cannot move money or place trades.' },
  { icon: 'eyeOff', title: 'No passwords stored', text: 'You sign in on your bank\u2019s or broker\u2019s own screen. Those credentials never reach our servers.' },
  { icon: 'shield', title: 'Yours to disconnect', text: 'Remove any connection whenever you like from the Connections page.' },
];

export function Security() {
  return (
    <section aria-labelledby="security-title" className={`${sectionClass} pb-20`}>
      <div className="grid gap-8 border-t border-cp-border pt-10 lg:grid-cols-[1fr_1.1fr] lg:gap-14">
        <div className="min-w-0">
          <h2 id="security-title" className="mb-5 text-pretty text-[26px] font-medium leading-tight tracking-[-0.01em]">
            Secure by design, direct to your broker.
          </h2>
          <div className="flex flex-col gap-3.5 text-[15px] leading-[1.7] text-cp-muted">
            <p className="m-0">
              Every connection is made through secure, read-only access that you approve on your
              bank&rsquo;s or broker&rsquo;s own sign-in screen. Your credentials are never stored on our
              servers, and access is read-only, always.
            </p>
            <p className="m-0">
              CapitalPulse is built and maintained with obsessive attention to one problem: seeing one honest
              number for your whole household, in any currency. That focus means fast fixes, real answers
              when you write in, and a roadmap shaped entirely by what actually helps you track your money.
            </p>
          </div>
        </div>
        <ul className="m-0 flex list-none flex-col p-0">
          {POINTS.map((point) => (
            <li key={point.title} className="flex items-start gap-3 border-b border-cp-border py-4 first:pt-0 last:border-b-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-cp-accent-soft text-cp-accent">
                <AppIcon name={point.icon} size={18} color="currentColor" />
              </span>
              <div className="min-w-0">
                <div className="text-[15px] font-medium">{point.title}</div>
                <p className="m-0 mt-0.5 text-sm leading-[1.6] text-cp-muted">{point.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
