import type { ReactNode } from 'react';
import { AppIcon, type AppIconName } from '@/design/Icons';

/** Card for one group of settings: accent icon well, title, one line of context. */
export function SettingsSection({
  id,
  icon,
  title,
  description,
  children,
}: {
  /** Anchor for the section nav (`#id`). */
  id: string;
  icon: AppIconName;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  const headingId = `${id}-title`;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      data-settings-section={id}
      className="scroll-mt-32 rounded-cp-md border border-cp-border bg-cp-card p-5 sm:p-6 lg:scroll-mt-24"
    >
      <SettingsSectionHeader icon={icon} title={title} headingId={headingId} description={description} />
      {children}
    </section>
  );
}

/** The icon well, title and one-line description at the top of a settings card. */
export function SettingsSectionHeader({
  icon,
  title,
  headingId,
  description,
}: {
  icon: AppIconName;
  title: ReactNode;
  headingId: string;
  description?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <span
        aria-hidden
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-cp-accent-soft text-cp-accent"
      >
        <AppIcon name={icon} size={18} color="currentColor" />
      </span>
      <div className="min-w-0">
        <h2 id={headingId} className="text-lg font-medium tracking-tight text-cp-text">
          {title}
        </h2>
        {description ? <p className="mt-0.5 text-[13px] text-cp-muted">{description}</p> : null}
      </div>
    </div>
  );
}

/** One setting: what it is on the left, its control on the right (stacked on a phone). */
export function SettingsRow({
  title,
  description,
  children,
  align = 'center',
}: {
  title: ReactNode;
  description?: ReactNode;
  /** The control. */
  children: ReactNode;
  align?: 'center' | 'start';
}) {
  return (
    <div
      className={`flex flex-col gap-3 border-t border-cp-border py-4 last:pb-0 sm:flex-row sm:justify-between sm:gap-6 ${
        align === 'center' ? 'sm:items-center' : 'sm:items-start'
      }`}
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-cp-text">{title}</p>
        {description ? <p className="mt-0.5 max-w-[520px] text-[13px] text-cp-muted">{description}</p> : null}
      </div>
      <div className="flex shrink-0 items-center">{children}</div>
    </div>
  );
}

/** On / off switch. The 24px track sits in a 40px tap area. */
export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Accessible name. */
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group inline-flex h-10 w-12 shrink-0 items-center justify-center rounded-cp focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        aria-hidden
        className={`relative h-6 w-10 rounded-full border transition-colors group-focus-visible:ring-2 group-focus-visible:ring-primary-300 ${
          checked ? 'border-cp-accent bg-cp-accent' : 'border-cp-border bg-cp-canvas'
        }`}
      >
        <span
          className={`absolute top-[2px] h-[18px] w-[18px] rounded-full transition-[left] motion-reduce:transition-none ${
            checked ? 'left-[18px] bg-white' : 'left-[2px] bg-cp-muted'
          }`}
        />
      </span>
    </button>
  );
}
