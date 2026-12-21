import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ProfileSection from '@/features/settings/ProfileSection';
import PreferencesSection from '@/features/settings/PreferencesSection';
import NotificationsSection from '@/features/settings/NotificationsSection';
import { MemoriesSection } from '@/features/settings/MemoriesSection';
import { AppearanceSection } from '@/features/settings/AppearanceSection';
import { CurrencySection } from '@/features/settings/CurrencySection';
import { WidgetLinksPanel } from '@/features/spending/WidgetLinksPanel';
import { IphoneCapturePanel } from '@/features/iphone/IphoneCapturePanel';
import type { ChatTransportValue } from '@/features/chat/useChatTransport';
import { PageShell } from '@/design/PageShell';
import { AppIcon } from '@/design/Icons';
import { Button } from '@/components/ui/Button';
import { getErrorMessage } from '@/lib/api/errors';

// LAUNCH-HIDDEN: these settings never reach the backend. Flip a flag to true once its save is wired.
// - Preferences: Save is a fake 500ms delay (TODO), and date/number format are not read anywhere.
//   Default currency lives in CurrencySection.
// - Notifications: Save is a fake delay (TODO); no notification sender exists.
// - Data & Privacy: Export shows "available soon" alert; Delete Account shows "contact support" alert (both TODO).
const SHOW_PREFERENCES = false;
const SHOW_NOTIFICATIONS = false;
const SHOW_DATA_PRIVACY = false;

const SettingsPage = () => {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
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

  const handleExportData = async () => {
    try {
    // TODO: Implement API call to export data
      alert('Data export will be available soon!');
    } catch (error: unknown) {
      alert('Failed to export data: ' + getErrorMessage(error, ''));
    }
  };

  const handleDeleteAccount = async () => {
    try {
    // TODO: Implement API call to delete account
      alert('Account deletion will be available soon. Please contact support.');
      setShowDeleteConfirm(false);
    } catch (error: unknown) {
      alert('Failed to delete account: ' + getErrorMessage(error, ''));
    }
  };

  return (
    <PageShell
      title="Settings"
      description="Your profile, appearance, default currency, what the assistant remembers, and your spending display links"
    >
      <div className="max-w-3xl mx-auto space-y-6">
        <ProfileSection />
        <AppearanceSection />
        <CurrencySection />
        {SHOW_PREFERENCES && <PreferencesSection />}
        {SHOW_NOTIFICATIONS && <NotificationsSection />}
        {memoriesReady ? <MemoriesSection transport={memoryTransport} /> : null}
        {/* Read-only spending links for the fridge tablet (/kiosk) and the iPhone widget. */}
        <WidgetLinksPanel />
        <IphoneCapturePanel />

        {SHOW_DATA_PRIVACY && (
          <div className="bg-cp-card border border-cp-border rounded-cp-md p-6">
            <h2 className="text-xl font-medium text-cp-text tracking-tight mb-6">Data & Privacy</h2>

            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border border-cp-border rounded-cp">
                <div>
                  <h3 className="font-medium text-cp-text">Export Portfolio Data</h3>
                  <p className="text-sm text-cp-muted mt-1">
                    Download all your portfolio data in JSON format
                  </p>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleExportData}
                  icon={<AppIcon name="download" size={16} color="currentColor" />}
                  className="whitespace-nowrap shrink-0"
                >
                  Export
                </Button>
              </div>

              <div className="p-4 border border-cp-loss-border bg-cp-loss-soft rounded-cp">
                <div className="flex items-start gap-3">
                  <AppIcon name="warning" size={20} color="var(--cp-loss)" />
                  <div className="flex-1">
                    <h3 className="font-medium text-cp-loss">Delete Account</h3>
                    <p className="text-sm text-red-700 mt-1">
                      Permanently delete your account and all associated data. This action cannot be undone.
                    </p>
                    {!showDeleteConfirm ? (
                      <Button
                        variant="danger"
                        size="sm"
                        className="mt-3"
                        onClick={() => setShowDeleteConfirm(true)}
                        icon={<AppIcon name="trash" size={16} color="currentColor" />}
                      >
                        Delete Account
                      </Button>
                    ) : (
                      <div className="mt-3 space-y-3">
                        <p className="text-sm font-medium text-cp-loss">
                          Are you absolutely sure? This cannot be undone.
                        </p>
                        <div className="flex flex-wrap gap-3">
                          <Button variant="danger" size="sm" onClick={handleDeleteAccount}>
                            Yes, Delete My Account
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setShowDeleteConfirm(false)}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </PageShell>
  );
};

export default SettingsPage;
