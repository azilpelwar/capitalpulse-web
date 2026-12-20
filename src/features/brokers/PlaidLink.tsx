import { useCallback, useEffect, useState, useRef } from 'react';
import {
  usePlaidLink,
  type PlaidLinkOnExit,
  type PlaidLinkOnSuccessMetadata,
  type PlaidLinkOptions,
} from 'react-plaid-link';
import { brokerService } from '@/services/broker';
import { AppIcon } from '@/design/Icons';
import { getErrorMessage } from '@/lib/api/errors';
import type { SuccessResponse } from '@/types/broker';
import { savePendingPlaidLink } from '@/features/connections/plaidOAuth';

interface PlaidLinkProps {
  onSuccess?: (res: SuccessResponse, metadata: PlaidLinkOnSuccessMetadata) => void;
  onExit?: PlaidLinkOnExit;
}

/**
 * PlaidLink Component - Handles Plaid Link modal flow
 * @param onSuccess - Callback when Plaid connection succeeds
 * @param onExit - Callback when user exits Plaid Link
 */
const PlaidLink = ({ onSuccess, onExit }: PlaidLinkProps) => {
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const hasLoadedRef = useRef(false);
  const isLoadingRef = useRef(false);

  // Fetch link token on component mount
  useEffect(() => {
    if (!hasLoadedRef.current) {
      hasLoadedRef.current = true;

      const fetchLinkToken = async () => {
        // Prevent multiple simultaneous calls
        if (isLoadingRef.current) {
          return;
        }

        isLoadingRef.current = true;
        try {
          setIsLoading(true);
          setError(null);
          const response = await brokerService.createPlaidLinkToken();

          if (response?.link_token) {
            // Kept for the mobile OAuth return to /connections (see connections/plaidOAuth.ts).
            savePendingPlaidLink(response.link_token, 'investments');
            setLinkToken(response.link_token);
          } else {
            throw new Error('No link token received');
          }
        } catch (err: unknown) {
          console.error('Failed to create Plaid link token:', err);
          setError(getErrorMessage(err, 'Failed to initialize Plaid connection'));
        } finally {
          setIsLoading(false);
          isLoadingRef.current = false;
        }
      };

      fetchLinkToken();
    }
  }, []);

  // Handle successful Plaid Link connection
  const onPlaidSuccess = useCallback(async (publicToken: string, metadata: PlaidLinkOnSuccessMetadata) => {
    try {
      // Exchange public token for access token
      const response = await brokerService.exchangePlaidPublicToken(publicToken);

      if (response?.success) {
        onSuccess?.(response, metadata);
      } else {
        throw new Error(response?.message || 'Failed to exchange token');
      }
    } catch (err: unknown) {
      console.error('Failed to exchange Plaid token:', err);
      setError(getErrorMessage(err, 'Failed to connect account'));
    }
  }, [onSuccess]);

  // Handle Plaid Link exit
  const onPlaidExit = useCallback<PlaidLinkOnExit>((err, metadata) => {
    onExit?.(err, metadata);
  }, [onExit]);

  // Initialize Plaid Link
  const config: PlaidLinkOptions = {
    token: linkToken,
    onSuccess: onPlaidSuccess,
    onExit: onPlaidExit,
  };

  const { open, ready } = usePlaidLink(config);

  // Auto-open Plaid Link when ready
  useEffect(() => {
    if (ready && linkToken) {
      open();
    }
  }, [ready, linkToken, open]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-8 space-y-4">
        <AppIcon name="spinner" size={28} className="text-cp-accent animate-spin" />
        <p className="text-sm text-cp-muted">Opening Plaid…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-cp-canvas border border-cp-border rounded-cp">
        <p className="text-sm text-cp-loss">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-3 text-sm text-cp-accent hover:opacity-80 font-medium"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center p-8 space-y-4">
      <AppIcon name="bank" size={40} className="text-cp-muted" />
      <div className="text-center">
        <h3 className="text-lg font-medium text-cp-text tracking-tight">Connect an investment account</h3>
        <p className="text-sm text-cp-muted mt-2">
          Sign in to your US or Canadian brokerage through Plaid. We only get read access.
        </p>
      </div>
      <button
        onClick={() => open()}
        disabled={!ready}
        className="bg-cp-accent hover:opacity-90 disabled:opacity-50 text-white font-medium py-2.5 px-6 rounded-cp transition-opacity duration-200 flex items-center gap-2"
      >
        <AppIcon name="bank" size={16} />
        <span>Continue to Plaid</span>
      </button>
    </div>
  );
};

export default PlaidLink;
