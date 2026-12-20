import { useTheme, type ThemePreference } from '@/contexts/useTheme';
import { useAmountsHidden } from '@/contexts/useAmountsHidden';
import { AppIcon, type AppIconName } from '@/design/Icons';

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: AppIconName }[] = [
  { value: 'system', label: 'System', icon: 'monitor' },
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
];

/** Theme (System / Light / Dark) and the hide-amounts privacy switch. Both are saved on this device. */
export function AppearanceSection() {
  const { preference, setPreference } = useTheme();
  const { hidden, toggle } = useAmountsHidden();

  return (
    <div className="bg-cp-card border border-cp-border rounded-cp-md p-6">
      <h2 className="text-xl font-medium text-cp-text tracking-tight mb-6">Appearance & privacy</h2>

      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-medium text-cp-text">Theme</h3>
            <p className="text-sm text-cp-muted mt-1">System follows your device's light or dark setting.</p>
          </div>
          <div role="radiogroup" aria-label="Theme" className="inline-flex shrink-0 rounded-cp border border-cp-border p-0.5">
            {THEME_OPTIONS.map((option) => {
              const active = preference === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPreference(option.value)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-cp text-sm font-medium transition-colors ${
                    active ? 'bg-cp-accent-soft text-cp-accent' : 'text-cp-muted hover:text-cp-text'
                  }`}
                >
                  <AppIcon name={option.icon} size={16} color="currentColor" />
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-medium text-cp-text">Hide amounts</h3>
            <p className="text-sm text-cp-muted mt-1">
              Masks balances and values when you show the app to someone. Toggle anytime with the eye icon or the
              <kbd className="mx-1 rounded bg-cp-canvas border border-cp-border px-1.5 text-xs">I</kbd>key.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={hidden}
            aria-label="Hide amounts"
            onClick={toggle}
            className="relative h-6 w-11 shrink-0 rounded-full border border-cp-border transition-colors"
            style={{ background: hidden ? 'var(--cp-accent)' : 'var(--cp-canvas)' }}
          >
            <span
              aria-hidden
              className="absolute top-[3px] h-4 w-4 rounded-full transition-all"
              style={{ left: hidden ? 23 : 3, background: hidden ? 'var(--cp-card)' : 'var(--cp-text-muted)' }}
            />
          </button>
        </div>
      </div>
    </div>
  );
}
