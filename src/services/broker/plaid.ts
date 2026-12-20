import { apiRequest, getApiUrl } from '@/lib/api/client';
import { ApiError, getErrorMessage, isApiError } from '@/lib/api/errors';
import type {
  HoldingsSyncResponse,
  PlaidInstitutionsResponse,
  PlaidLinkTokenResponse,
  SuccessResponse,
} from '@/types/broker';

export async function createPlaidLinkToken(): Promise<PlaidLinkTokenResponse | undefined> {
  try {
    return await apiRequest<PlaidLinkTokenResponse>('/plaid', {
      method: 'POST',
      body: { action: 'create_link_token' },
      fallbackMessage: 'Failed to create Plaid link token',
      parseErrorBody: true,
    });
  } catch (error: unknown) {
    console.error('Failed to create Plaid link token:', error);

    const errMessage = error instanceof Error ? error.message : '';
    if (
      errMessage &&
      (errMessage.includes('Failed to fetch') ||
        errMessage.includes('NetworkError') ||
        errMessage.includes('Network request failed') ||
        (error instanceof TypeError && errMessage.includes('fetch')) ||
        (error instanceof Error && error.name === 'TypeError' && errMessage.includes('fetch')))
    ) {
      const apiUrl = getApiUrl('/plaid');
      throw new Error(
        `Network error: Unable to reach the API server. ` +
          `Please check:\n` +
          `1. API URL is correct: ${apiUrl}\n` +
          `2. Server is running and accessible\n` +
          `3. CORS is properly configured on the backend\n` +
          `4. No firewall/proxy blocking the request\n\n` +
          `Original error: ${errMessage}`,
      );
    }

    if (isApiError(error) && error.status !== undefined) {
      if (error.details) {
        throw new ApiError(error.message || 'Failed to initialize Plaid connection', {
          status: error.status,
          details: error.details,
        });
      }
      if (error.status === 401 || error.status === 403) {
        throw error;
      }
      throw new Error(
        error.message || 'Failed to initialize Plaid connection. Please try again.',
      );
    }
    throw new Error(
      getErrorMessage(
        error,
        'Failed to initialize Plaid connection. Please check your connection and try again.',
      ),
    );
  }
}

export async function exchangePlaidPublicToken(
  publicToken: string,
): Promise<SuccessResponse | undefined> {
  try {
    return await apiRequest<SuccessResponse>('/plaid', {
      method: 'POST',
      body: { action: 'exchange_token', public_token: publicToken },
      fallbackMessage: 'Failed to exchange Plaid token',
      // Show the backend's message, e.g. "already connected, disconnect first" (409).
      parseErrorBody: true,
    });
  } catch (error: unknown) {
    console.error('Failed to exchange Plaid token:', error);
    if (isApiError(error) && error.status !== undefined) {
      throw error;
    }
    throw new Error('Failed to connect Plaid account. Please try again.');
  }
}

export async function getPlaidInstitutions(): Promise<PlaidInstitutionsResponse | undefined> {
  try {
    return await apiRequest<PlaidInstitutionsResponse>('/plaid', {
      method: 'POST',
      body: { action: 'get_institutions' },
      fallbackMessage: 'Failed to get Plaid institutions',
      parseErrorBody: false,
    });
  } catch (error: unknown) {
    console.error('Failed to get Plaid institutions:', error);
    if (isApiError(error) && error.status !== undefined) {
      throw error;
    }
    throw new Error('Failed to load connected institutions. Please try again.');
  }
}

export async function syncPlaidHoldings(
  itemId: string,
): Promise<HoldingsSyncResponse | undefined> {
  try {
    return await apiRequest<HoldingsSyncResponse>('/plaid', {
      method: 'POST',
      body: { action: 'sync_holdings', item_id: itemId },
      fallbackMessage: 'Failed to sync Plaid holdings',
      parseErrorBody: false,
    });
  } catch (error: unknown) {
    console.error('Failed to sync Plaid holdings:', error);
    if (isApiError(error) && error.status !== undefined) {
      throw error;
    }
    throw new Error('Failed to sync holdings. Please try again.');
  }
}

export async function syncAllPlaidHoldings(): Promise<HoldingsSyncResponse | undefined> {
  try {
    return await apiRequest<HoldingsSyncResponse>('/plaid', {
      method: 'POST',
      body: { action: 'sync_all' },
      fallbackMessage: 'Failed to sync all Plaid holdings',
      parseErrorBody: false,
    });
  } catch (error: unknown) {
    console.error('Failed to sync all Plaid holdings:', error);
    if (isApiError(error) && error.status !== undefined) {
      throw error;
    }
    throw new Error('Failed to sync all holdings. Please try again.');
  }
}

export async function disconnectPlaidInstitution(
  itemId: string,
): Promise<SuccessResponse | undefined> {
  try {
    return await apiRequest<SuccessResponse>('/plaid', {
      method: 'POST',
      body: { action: 'disconnect', item_id: itemId },
      fallbackMessage: 'Failed to disconnect Plaid institution',
      parseErrorBody: false,
    });
  } catch (error: unknown) {
    console.error('Failed to disconnect Plaid institution:', error);
    if (isApiError(error) && error.status !== undefined) {
      throw error;
    }
    throw new Error('Failed to disconnect institution. Please try again.');
  }
}
