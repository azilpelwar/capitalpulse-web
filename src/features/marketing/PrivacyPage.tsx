import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag } from '@/design/Flag';
import { AppIcon, type AppIconName } from '@/design/Icons';
import { Footer } from '@/features/marketing/sections/Footer';
import { Eyebrow, PublicHeader, quietLinkClass } from '@/features/marketing/publicUi';
import {
  PRIVACY_CONTACT_EMAIL,
  PRIVACY_LAST_UPDATED,
  privacyIntro,
  privacySections,
  privacySummary,
} from '@/features/marketing/privacyContent';

const CONTACT_ID = 'contact';

const NAV_ITEMS = [
  ...privacySections.map((section) => ({ id: section.id, title: section.title })),
  { id: CONTACT_ID, title: 'Contact' },
];

/** A section counts as "current" once its top has passed this many pixels below the top of the window. */
const ACTIVE_OFFSET = 120;

/** Id of the section being read, for the highlight in "On this page". */
function useActiveSection(ids: readonly string[]): string {
  const [active, setActive] = useState(ids[0] ?? '');

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = ids[0] ?? '';
      for (const id of ids) {
        const node = document.getElementById(id);
        if (node && node.getBoundingClientRect().top <= ACTIVE_OFFSET) current = id;
      }
      // At the very bottom the last sections may never reach the offset.
      const page = document.documentElement;
      if (page.scrollHeight > window.innerHeight && window.innerHeight + window.scrollY >= page.scrollHeight - 2) {
        current = ids[ids.length - 1] ?? current;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [ids]);

  return active;
}

const NAV_IDS = NAV_ITEMS.map((item) => item.id);

function IconWell({ icon }: { icon: AppIconName }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-cp-accent-soft text-cp-accent">
      <AppIcon name={icon} size={18} color="currentColor" />
    </span>
  );
}

function SectionHeading({ icon, title, optional }: { icon: AppIconName; title: string; optional?: boolean }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
      <IconWell icon={icon} />
      <h2 className="m-0 min-w-0 text-xl font-medium tracking-[-0.01em]">{title}</h2>
      {optional && <Flag dot={false}>Optional</Flag>}
    </div>
  );
}

const SECTION = 'scroll-mt-6 border-t border-cp-border py-7';
const BODY = 'flex flex-col gap-3 text-[15px] leading-[1.7] text-cp-muted';
const TEXT_LINK = 'inline-flex min-h-10 items-center text-cp-accent hover:underline';

/** Public privacy policy (/privacy). No sign-in, no API calls. */
const PrivacyPage = () => {
  const active = useActiveSection(NAV_IDS);
  const jumpList = useRef<HTMLDetailsElement>(null);

  return (
    <div className="min-h-screen bg-cp-canvas text-cp-text">
      <PublicHeader>
        <Link to="/" className={`${quietLinkClass} no-underline`}>
          Back to home
        </Link>
      </PublicHeader>

      <div className="mx-auto flex w-full max-w-cp items-start gap-14 px-4 pt-4 sm:px-8 sm:pt-10">
        <nav
          aria-label="On this page"
          className="sticky top-6 hidden max-h-[calc(100vh-48px)] w-[248px] shrink-0 overflow-y-auto lg:block"
        >
          <Eyebrow className="mb-2.5">On this page</Eyebrow>
          <ul className="m-0 list-none p-0">
            {NAV_ITEMS.map((item) => {
              const isActive = item.id === active;
              return (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    aria-current={isActive ? 'location' : undefined}
                    className={`block border-l-2 px-3 py-1.5 text-[13px] no-underline hover:text-cp-text ${
                      isActive ? 'border-cp-accent font-medium text-cp-text' : 'border-cp-border text-cp-muted'
                    }`}
                  >
                    {item.title}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <main className="min-w-0 max-w-[760px] flex-1 pb-16">
          <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em] sm:text-[34px]">Privacy Policy</h1>
          <p className="mb-5 mt-2 text-sm text-cp-muted">Last updated: {PRIVACY_LAST_UPDATED}</p>
          <p className="mb-7 mt-0 text-base leading-[1.7] text-cp-muted">{privacyIntro}</p>

          <details
            ref={jumpList}
            className="group mb-5 rounded-cp-md border border-cp-border bg-cp-card lg:hidden"
          >
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
              On this page
              <AppIcon
                name="chevronDown"
                size={16}
                color="currentColor"
                className="text-cp-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
              />
            </summary>
            <nav aria-label="On this page" className="border-t border-cp-border px-2 py-1">
              <ul className="m-0 list-none p-0">
                {NAV_ITEMS.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      onClick={(event) => {
                        // Close first, then jump: closing moves everything below the list up.
                        event.preventDefault();
                        jumpList.current?.removeAttribute('open');
                        window.history.pushState(null, '', `#${item.id}`);
                        const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                        document.getElementById(item.id)?.scrollIntoView?.({ behavior: calm ? 'instant' : 'smooth' });
                      }}
                      className="flex min-h-10 items-center rounded-md px-2 text-sm text-cp-muted no-underline hover:text-cp-text"
                    >
                      {item.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </details>

          <section aria-labelledby="short-version" className="mb-3 rounded-cp-md border border-cp-border bg-cp-card p-5 sm:p-6">
            <Eyebrow className="mb-4">
              <span id="short-version">The short version</span>
            </Eyebrow>
            <ul className="m-0 grid list-none gap-x-8 gap-y-5 p-0 sm:grid-cols-2">
              {privacySummary.map((item) => (
                <li key={item.title} className="flex items-start gap-3">
                  <IconWell icon={item.icon} />
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{item.title}</div>
                    <p className="m-0 mt-0.5 text-[13px] leading-normal text-cp-muted">{item.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {privacySections.map((section) => (
            <section key={section.id} id={section.id} className={SECTION}>
              <SectionHeading icon={section.icon ?? 'file'} title={section.title} optional={section.optional} />
              <div className={BODY}>
                {section.paragraphs?.map((text) => (
                  <p key={text} className="m-0">
                    {text}
                  </p>
                ))}
                {section.bullets && (
                  <ul className="m-0 flex list-disc flex-col gap-2 pl-5">
                    {section.bullets.map((text) => (
                      <li key={text}>{text}</li>
                    ))}
                  </ul>
                )}
                {section.links && (
                  <ul className="m-0 flex list-none flex-col p-0">
                    {section.links.map((link) => (
                      <li key={link.href}>
                        <a href={link.href} target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>
                          {link.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ))}

          <section id={CONTACT_ID} className={SECTION}>
            <SectionHeading icon="mail" title="Contact" />
            <p className="m-0 text-[15px] leading-[1.7] text-cp-muted">
              Questions, or a request to access, correct or delete your data? Email{' '}
              <a href={`mailto:${PRIVACY_CONTACT_EMAIL}`} className={`${TEXT_LINK} break-all`}>
                {PRIVACY_CONTACT_EMAIL}
              </a>
              .
            </p>
          </section>
        </main>
      </div>

      <Footer trademarkNote={false} />
    </div>
  );
};

export default PrivacyPage;
