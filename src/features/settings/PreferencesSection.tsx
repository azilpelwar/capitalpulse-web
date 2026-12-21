import { useState, type ChangeEvent } from 'react';
import { AppIcon } from '@/design/Icons';
import { Button } from '@/components/ui/Button';

interface PreferencesState {
  dateFormat: string;
  numberFormat: string;
}

interface SaveMessage {
  type: 'success' | 'error';
  text: string;
}

const PreferencesSection = () => {
  const [preferences, setPreferences] = useState<PreferencesState>({
    dateFormat: 'MM/DD/YYYY',
    numberFormat: '1,234.56'
  });
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<SaveMessage | null>(null);

  const handleChange = (key: keyof PreferencesState, value: string) => {
    setPreferences(prev => ({ ...prev, [key]: value }));
    setSaveMessage(null);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // TODO: Implement API call to save preferences
      await new Promise(resolve => setTimeout(resolve, 500));
      setSaveMessage({ type: 'success', text: 'Preferences saved successfully' });
    } catch {
      setSaveMessage({ type: 'error', text: 'Failed to save preferences' });
    } finally {
      setIsSaving(false);
    }
  };

  const fieldClass =
    'w-full px-3 py-2.5 bg-cp-canvas border border-cp-border rounded-cp text-cp-text focus:outline-none focus:ring-2 focus:ring-primary-300 focus:border-cp-accent';

  return (
    <div className="bg-cp-card border border-cp-border rounded-cp-md p-6">
      <h2 className="text-xl font-medium text-cp-text tracking-tight mb-6">Preferences</h2>

      <div className="space-y-4">
        <div>
          <label className="flex items-center gap-2 text-[13px] font-medium text-cp-muted mb-2">
            <AppIcon name="calendar" size={16} color="currentColor" />
            Date Format
          </label>
          <select
            value={preferences.dateFormat}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => handleChange('dateFormat', e.target.value)}
            className={fieldClass}
          >
            <option value="MM/DD/YYYY">MM/DD/YYYY (US)</option>
            <option value="DD/MM/YYYY">DD/MM/YYYY (International)</option>
            <option value="YYYY-MM-DD">YYYY-MM-DD (ISO)</option>
          </select>
        </div>

        <div>
          <label className="flex items-center gap-2 text-[13px] font-medium text-cp-muted mb-2">
            <AppIcon name="globe" size={16} color="currentColor" />
            Number Format
          </label>
          <select
            value={preferences.numberFormat}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => handleChange('numberFormat', e.target.value)}
            className={fieldClass}
          >
            <option value="1,234.56">1,234.56 (US)</option>
            <option value="1.234,56">1.234,56 (European)</option>
            <option value="1 234,56">1 234,56 (French)</option>
          </select>
        </div>

        <div className="pt-4">
          <Button
            variant="primary"
            className="w-full"
            onClick={handleSave}
            disabled={isSaving}
            loading={isSaving}
            icon={<AppIcon name="save" size={16} color="currentColor" />}
          >
            {isSaving ? 'Saving...' : 'Save Preferences'}
          </Button>

          {saveMessage && (
            <div
              className={`mt-3 p-3 rounded-cp text-sm border ${
                saveMessage.type === 'success'
                  ? 'bg-emerald-50 text-cp-gain border-emerald-200'
                  : 'bg-cp-loss-soft text-cp-loss border-cp-loss-border'
              }`}
            >
              {saveMessage.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PreferencesSection;
