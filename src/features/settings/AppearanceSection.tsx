import { useTheme, type ThemePreference } from '@/contexts/useTheme';
import { useAmountsHidden } from '@/contexts/useAmountsHidden';
import { Segmented, type SegmentedOption } from '@/design/Segmented';
import { SettingsRow, SettingsSection, Switch } from '@/features/settings/SettingsSection';

const THEME_OPTIONS: SegmentedOption<ThemePreference>[] = [
  { value: 'system', label: 'System', icon: 'monitor' },
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
];

/** Theme (System / Light / Dark) and the hide-amounts privacy switch. Both are saved on this device. */
export function AppearanceSection() {
  const { preference, setPreference } = useTheme();
  const { hidden, toggle } = useAmountsHidden();

  return (
    <SettingsSection
      id="appearance"
      icon="eye"
      title="Appearance and privacy"
      description="How the app looks on this device"
    >
      <SettingsRow title="Theme" description="System follows your device's light or dark setting.">
        <Segmented
          ariaLabel="Theme"
          options={THEME_OPTIONS}
          value={preference}
          onChange={setPreference}
          className="[&>button]:min-h-10"
        />
      </SettingsRow>
      <SettingsRow
        title="Hide amounts"
        description={
          <>
            Masks money values across the app, for when someone is looking over your shoulder. Toggle anytime with
            the eye icon or the
            <kbd className="mx-1 rounded border border-cp-border bg-cp-canvas px-1.5 text-xs">I</kbd>key.
          </>
        }
      >
        <Switch checked={hidden} onChange={toggle} label="Hide amounts" />
      </SettingsRow>
    </SettingsSection>
  );
}
