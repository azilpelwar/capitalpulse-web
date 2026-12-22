import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ProfileSection from '@/features/settings/ProfileSection';
import PreferencesSection from '@/features/settings/PreferencesSection';
import NotificationsSection from '@/features/settings/NotificationsSection';
import { MemoriesSection } from '@/features/settings/MemoriesSection';
import { AppearanceSection } from '@/features/settings/AppearanceSection';
import { CurrencySection } from '@/features/settings/CurrencySection';
import { MutedInsightsSection } from '@/features/settings/MutedInsightsSection';
import { DataPrivacySection } from '@/features/settings/DataPrivacySection';
import { SettingsNav, type SettingsNavItem } from '@/features/settings/SettingsNav';
import { WidgetLinksPanel } from '@/features/spending/WidgetLinksPanel';
import { IphoneCapturePanel } from '@/features/iphone/IphoneCapturePanel';
import type { ChatTransportValue } from '@/features/chat/useChatTransport';
import { PageShell } from '@/design/PageShell';

// LAUNCH-HIDDEN: these settings never reach the backend. Flip a flag to true once its save is wired.
// - Preferences: Save is a fake 500ms delay (TODO), and date/number format are not read anywhere.
//   Default currency lives in CurrencySection.
// - Notifications: Save is a fake delay (TODO); no notification sender exists.
const SHOW_PREFERENCES = false;
const SHOW_NOTIFICATIONS = false;

/** Section nav, in page order. Each id is the id of that section's element. */
const SECTIONS: readonly SettingsNavItem[] = [
  { id: 'profile', label: 'Profile', icon: 'user' },
  { id: 'appearance', label: 'Appearance and privacy', icon: 'eye' },
  { id: 'currency', label: 'Currency', icon: 'dollar' },
  { id: 'memory', label: 'Assistant memory', icon: 'comment' },
  { id: 'insights', label: 'Muted insights', icon: 'mute' },
  { id: 'links', label: 'Display links', icon: 'brokers' },
  { id: 'iphone', label: 'iPhone capture', icon: 'bolt' },
  { id: 'data', label: 'Data and privacy', icon: 'shield' },
];

const SettingsPage = () => {
  const [searchParams] = useSearchParams();
  const mockMemories = import.meta.env.DEV ? searchParams.get('mockMemories') : null;
  const [memoryTransport, setMemoryTransport] = useState<ChatTransportValue>({});

  useEffect(() => {
    if (mockMemories === null) {
      return undefined;
    }
    let active = true;
    void import('@/features/settings/memoryMock').then((mod) => {
      if (!active) {
        return;
      }
      const mode =
        mockMemories === 'empty' || mockMemories === 'error' ? mockMemories : 'list';
      setMemoryTransport({
        fetchImpl: mod.createMemoryMockFetch(mode),
        getToken: async () => 'dev-mock-token',
      });
    });
    return () => {
      active = false;
    };
  }, [mockMemories]);

  const memoriesReady = mockMemories === null || memoryTransport.fetchImpl !== undefined;

  return (
    <PageShell
      title="Settings"
      description="Your profile, appearance, default currency, what the assistant remembers, and your spending display links"
    >
      <div className="lg:flex lg:items-start lg:gap-8">
        <SettingsNav items={SECTIONS} />
        <div className="min-w-0 max-w-[780px] flex-1 space-y-5">
          <ProfileSection />
          <AppearanceSection />
          <CurrencySection />
          {SHOW_PREFERENCES && <PreferencesSection />}
          {SHOW_NOTIFICATIONS && <NotificationsSection />}
          {memoriesReady ? <MemoriesSection transport={memoryTransport} /> : null}
          <MutedInsightsSection />
          {/* Read-only spending links for the fridge tablet (/kiosk) and the iPhone widget. */}
          <WidgetLinksPanel />
          <IphoneCapturePanel />
          <DataPrivacySection />
        </div>
      </div>
    </PageShell>
  );
};

export default SettingsPage;
