import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/contexts/useAuth';
import { AppIcon } from '@/design/Icons';
import { DeleteAccountModal } from '@/features/settings/DeleteAccountModal';
import { SettingsRow, SettingsSection } from '@/features/settings/SettingsSection';
import { announceAccountDeleted } from '@/features/settings/accountDeleted';
import {
  accountErrorMessage,
  accountService,
  exportFileName,
  saveJsonFile,
  type DeleteAccountRequest,
} from '@/services/account';
import { INSIGHT_PREFERENCES_STORAGE_KEY } from '@/services/insightPreferences';

type ExportState = { status: 'idle' | 'working' | 'done' } | { status: 'error'; message: string };

/**
 * Data and privacy: take a copy of everything (one JSON file) or delete the
 * account and all of its data, after a typed confirmation.
 */
export function DataPrivacySection() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [exportState, setExportState] = useState<ExportState>({ status: 'idle' });
  const [deleteOpen, setDeleteOpen] = useState(false);

  const download = async () => {
    setExportState({ status: 'working' });
    try {
      const data = await accountService.exportAccount();
      saveJsonFile(data, exportFileName());
      setExportState({ status: 'done' });
    } catch (error: unknown) {
      setExportState({ status: 'error', message: accountErrorMessage(error, 'export') });
    }
  };

  // Rejects only while nothing has been deleted; after that it always finishes by leaving the app.
  const deleteEverything = async (request: DeleteAccountRequest) => {
    const result = await accountService.deleteAccount(request);

    if (!result.identityDeleted) {
      // The data is gone; the sign-in was not. One quiet retry while the token still works.
      try {
        await accountService.deleteAccount();
      } catch {
        // The backend removes the sign-in on its own later.
      }
    }

    try {
      window.localStorage.removeItem(INSIGHT_PREFERENCES_STORAGE_KEY);
    } catch {
      // nothing stored
    }
    announceAccountDeleted(result.identityDeleted);
    try {
      await logout();
    } catch {
      // The account no longer exists; leave the app either way.
    }
    navigate('/', { replace: true });
  };

  return (
    <SettingsSection
      id="data"
      icon="shield"
      title="Data and privacy"
      description="Your data is yours. Take a copy or remove it yourself, without writing to us."
    >
      <SettingsRow
        title="Download my data"
        description="One JSON file with your holdings, transactions, connections list and saved memories. Passwords and access tokens are never included."
      >
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="min-h-10"
          loading={exportState.status === 'working'}
          icon={<AppIcon name="download" size={16} color="currentColor" />}
          onClick={() => void download()}
        >
          {exportState.status === 'working' ? 'Preparing…' : 'Download'}
        </Button>
      </SettingsRow>
      {exportState.status === 'done' ? (
        <p role="status" className="-mt-1 pb-3 text-[13px] text-cp-muted">
          Your download has started. Look for a file named capitalpulse-export in your downloads.
        </p>
      ) : null}
      {exportState.status === 'error' ? (
        <p role="alert" className="-mt-1 pb-3 text-[13px] text-cp-loss">
          {exportState.message}
        </p>
      ) : null}

      <SettingsRow
        title="Delete my account and data"
        description="Removes your account, holdings, transactions and memories, and disconnects every bank, broker and Gmail link. This cannot be undone. A confirmation dialog opens first."
      >
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setDeleteOpen(true)}
          className="inline-flex min-h-10 items-center justify-center rounded-cp border border-cp-border px-3 py-2 text-sm font-medium text-cp-loss transition-colors hover:border-cp-loss-border focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
        >
          Delete account
        </button>
      </SettingsRow>

      <p className="border-t border-cp-border pt-3 text-xs text-cp-muted">
        To remove one source only, disconnect it on{' '}
        <Link to="/connections" className="text-cp-accent underline underline-offset-2">
          Connections
        </Link>
        . See the{' '}
        <Link to="/privacy" className="text-cp-accent underline underline-offset-2">
          Privacy Policy
        </Link>{' '}
        for what we keep and for how long.
      </p>

      <DeleteAccountModal open={deleteOpen} onClose={() => setDeleteOpen(false)} onDelete={deleteEverything} />
    </SettingsSection>
  );
}
