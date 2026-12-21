import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/useAuth';
import { AppIcon } from '@/design/Icons';
import { friendlyError } from './friendlyError';
import { gmailService } from '@/services/gmail';

/**
 * Google sends the user here after the consent screen. The code and state go
 * to the API with the Clerk token; the API checks the state belongs to this
 * user. Then the first sync starts and the user lands on Connections.
 */
export default function GmailCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [asyncError, setAsyncError] = useState<string | null>(null);
  const started = useRef(false);
  const { user, loading: authLoading } = useAuth();

  const code = params.get('code');
  const state = params.get('state');
  const denied = params.get('error');
  const paramError =
    denied || !code || !state
      ? denied === 'access_denied'
        ? 'Gmail was not connected because access was not allowed on the Google screen.'
        : 'Google did not return a sign-in. Start again from Connections.'
      : null;
  const signedOut = !authLoading && !user?.id;
  const error =
    paramError ??
    (signedOut ? 'Sign in to CapitalPulse first, then connect Gmail again from Connections.' : null) ??
    asyncError;

  useEffect(() => {
    if (authLoading || started.current || paramError || !user?.id || !code || !state) return;
    started.current = true;
    void (async () => {
      try {
        await gmailService.connectGmail(code, state);
      } catch (e: unknown) {
        setAsyncError(friendlyError(e, "Couldn't finish connecting Gmail. Try again from Connections."));
        return;
      }
      // First check runs in the background; a slow inbox must not block the page.
      void gmailService.syncGmail().catch(() => undefined);
      navigate('/connections?gmail=connected', { replace: true });
    })();
  }, [authLoading, user, paramError, code, state, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-cp-canvas p-6">
      <div className="w-full max-w-md rounded-cp-md border border-cp-border bg-cp-card p-6 text-center">
        {error ? (
          <>
            <AppIcon name="alert" size={24} className="mx-auto text-cp-loss" />
            <p role="alert" className="mt-3 text-sm text-cp-text">
              {error}
            </p>
            <Link to="/connections" className="mt-4 inline-block text-sm text-cp-accent underline underline-offset-2">
              Back to Connections
            </Link>
          </>
        ) : (
          <p role="status" className="flex items-center justify-center gap-2 text-sm text-cp-text">
            <AppIcon name="spinner" size={18} className="animate-spin text-cp-accent" />
            Connecting Gmail…
          </p>
        )}
      </div>
    </div>
  );
}
