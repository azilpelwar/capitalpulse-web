import { useState, type ChangeEvent } from 'react';
import { useAuth } from '@/contexts/useAuth';
import { AppIcon } from '@/design/Icons';
import { SettingsSection } from '@/features/settings/SettingsSection';
import { Button } from '@/components/ui/Button';
import { getErrorMessage } from '@/lib/api/errors';

interface ProfileFormData {
  name: string;
  email: string;
}

// LAUNCH-HIDDEN: Edit Profile only fakes a save (TODO: API call) and Change Password has no handler.
// Name/email stay visible read-only; Clerk's account menu (avatar, top right) handles real edits.
const SHOW_PROFILE_EDIT = false;

const ProfileSection = () => {
  const { user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formData, setFormData] = useState<ProfileFormData>({
    name: user?.name || 'User',
    email: user?.email || '',
  });

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // TODO: Implement API call to update profile
      await new Promise(resolve => setTimeout(resolve, 500));
      setIsEditing(false);
    } catch (error: unknown) {
      alert('Failed to save profile: ' + getErrorMessage(error, ''));
    } finally {
      setIsSaving(false);
    }
  };

  const handleNameChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, name: e.target.value }));
  };

  const initial = (formData.name.trim().charAt(0) || '?').toUpperCase();

  return (
    <SettingsSection id="profile" icon="user" title="Profile" description="Your sign-in details">
      <div className="space-y-4 border-t border-cp-border pt-4">
        <div className="flex items-center gap-4">
          <span
            aria-hidden
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-cp-accent-soft text-xl font-medium text-cp-accent"
          >
            {initial}
          </span>
          <dl className="min-w-0 flex-1">
            <dt className="sr-only">Name</dt>
            <dd className="text-base font-medium text-cp-text">
              {isEditing ? (
                <input
                  type="text"
                  aria-label="Name"
                  value={formData.name}
                  onChange={handleNameChange}
                  className="w-full rounded-cp border border-cp-border bg-cp-canvas px-3 py-2.5 text-cp-text focus:border-cp-accent focus:outline-none focus:ring-2 focus:ring-primary-300"
                />
              ) : (
                <span className="break-words">{formData.name}</span>
              )}
            </dd>
            <dt className="sr-only">Email</dt>
            <dd className="break-all text-[13px] text-cp-muted">{formData.email}</dd>
          </dl>
        </div>
        <p className="text-xs text-cp-muted">
          {SHOW_PROFILE_EDIT
            ? 'Email cannot be changed. Contact support if needed.'
            : 'To change your name, email or password, use Manage account in the avatar menu (top right).'}
        </p>

        {SHOW_PROFILE_EDIT && (
          <div className="flex gap-3 pt-4">
            {isEditing ? (
              <>
                <Button variant="secondary" onClick={() => setIsEditing(false)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleSave}
                  disabled={isSaving}
                  loading={isSaving}
                  icon={<AppIcon name="save" size={16} color="currentColor" />}
                >
                  {isSaving ? 'Saving...' : 'Save Changes'}
                </Button>
              </>
            ) : (
              <Button variant="primary" onClick={() => setIsEditing(true)}>
                Edit Profile
              </Button>
            )}
          </div>
        )}

        {SHOW_PROFILE_EDIT && (
          <div className="pt-4 border-t border-cp-border">
            <button type="button" className="text-cp-accent hover:opacity-80 text-sm font-medium">
              Change Password
            </button>
          </div>
        )}
      </div>
    </SettingsSection>
  );
};

export default ProfileSection;
