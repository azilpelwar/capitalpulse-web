import { useTheme, type ThemePreference } from '@/contexts/useTheme';
import { AppIcon, type AppIconName } from '@/design/Icons';

interface ThemeToggleProps {
  /** Show the current mode's name beside the icon (landing page header). */
  showLabel?: boolean;
  className?: string;
}


const MODES: Record<ThemePreference, { icon: AppIconName; name: string }> = {
  system: { icon: 'monitor', name: 'System' },
  light: { icon: 'sun', name: 'Light' },
  dark: { icon: 'moon', name: 'Dark' },
};

const NEXT: Record<ThemePreference, ThemePreference> = { system: 'light', light: 'dark', dark: 'system' };

function nextPreference(current: ThemePreference): ThemePreference {
  return NEXT[current];
}

/**
 * Theme button wired to the shared ThemeProvider. Each click cycles
 * System (follow the device) → Light → Dark → System. The icon shows the current mode.
 */
export function ThemeToggle({ showLabel = false, className = '' }: ThemeToggleProps) {
  const { preference, setPreference } = useTheme();
  const current = MODES[preference];
  const next = MODES[nextPreference(preference)];
  const label = `Theme: ${current.name}${preference === 'system' ? ' (follows your device)' : ''}. Switch to ${next.name}.`;

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setPreference(nextPreference(preference))}
      className={`inline-flex h-10 md:h-9 ${showLabel ? 'gap-1.5 px-3' : 'w-10 md:w-9'} items-center justify-center rounded-cp border border-cp-border bg-transparent text-sm font-medium text-cp-muted transition-colors duration-200 hover:bg-cp-canvas hover:text-cp-text ${className}`}
    >
      <AppIcon name={current.icon} size={18} color="currentColor" />
      {showLabel && <span aria-hidden>{current.name}</span>}
    </button>
  );
}
