/**
 * Auth token cache + headers + auth-error retry (moved 1:1 from config/api.ts).
 */
import { isApiError } from '@/lib/api/errors';
import { getTokenTiming, shouldRefreshToken } from '@/lib/api/jwt';
import type { AuthHeaders } from '@/types/api';

// Track token refresh state to prevent concurrent refreshes
let isRefreshingToken = false;
let tokenRefreshPromise: Promise<string | null> | null = null;

// In-memory token cache to avoid unnecessary Clerk API calls
let cachedToken: string | null = null;
let cachedTokenExpiration: number | null = null;
let cachedTokenIssuedAt: number | null = null; // Track when token was issued (iat) to calculate lifetime

// Get Clerk session token with proactive refresh based on expiration time
// Uses in-memory cache to avoid Clerk API calls on every navigation/component mount
// Clerk recommendation: Use cached tokens, but refresh proactively before expiration
export const getAuthToken = async (skipCache = false): Promise<string> => {
  if (typeof window !== 'undefined' && window.Clerk) {
    try {
      // If forcing skip cache (e.g., after error), skip our cache
      if (skipCache) {
        const freshToken = await window.Clerk.session?.getToken({ skipCache: true });
        if (!freshToken) {
          throw new Error('No authentication token available');
        }
        // Update cache with fresh token
        cachedToken = freshToken;
        const { exp, iat } = getTokenTiming(freshToken);
        cachedTokenExpiration = exp;
        cachedTokenIssuedAt = iat;
        return freshToken;
      }

      // Check our in-memory cache first to avoid Clerk API calls
      const now = Date.now();
      if (cachedToken && cachedTokenExpiration) {
        const timeUntilExpiration = cachedTokenExpiration - now;

        // Calculate token lifetime (from when it was issued to expiration)
        // Use cached iat if available, otherwise estimate conservatively
        let tokenLifetime: number;
        if (cachedTokenIssuedAt && cachedTokenExpiration) {
          // Exact lifetime: expiration - issued
          tokenLifetime = cachedTokenExpiration - cachedTokenIssuedAt;
        } else {
          // Estimate: assume token was just issued, so lifetime = time until expiration
          // This is conservative (smaller than actual lifetime for older tokens)
          tokenLifetime = Math.max(timeUntilExpiration, 60 * 1000); // At least 60 seconds
        }

        // Use percentage-based thresholds that work for any token lifetime
        // Refresh proactively when < 50% of lifetime remains (gives buffer before expiry)
        // Don't use token if < 25% of lifetime remains (too close to expiry)
        const refreshThresholdPercent = 0.50; // Refresh when < 50% of lifetime left
        const minValidPercent = 0.25; // Don't use token if < 25% of lifetime left
        const refreshThresholdMs = tokenLifetime * refreshThresholdPercent;
        const minValidTime = tokenLifetime * minValidPercent;

        // If token has > 50% of lifetime remaining, return cached token (NO Clerk API call)
        if (timeUntilExpiration > refreshThresholdMs) {
          // IMPORTANT: Return cached token WITHOUT calling Clerk - this avoids all network calls
          return cachedToken;
        }

        // If token has 25-50% of lifetime remaining, proactively refresh
        // Check BOTH flag and promise to prevent race conditions
        const shouldStartRefresh =
          timeUntilExpiration > minValidTime &&
          timeUntilExpiration <= refreshThresholdMs &&
          !isRefreshingToken &&
          !tokenRefreshPromise;

        if (shouldStartRefresh) {
          // Set flag and promise atomically to prevent race conditions
          isRefreshingToken = true;
          tokenRefreshPromise = (async () => {
            try {
              const freshToken = await window.Clerk?.session?.getToken({ skipCache: true });
              if (freshToken) {
                cachedToken = freshToken;
                const { exp, iat } = getTokenTiming(freshToken);
                cachedTokenExpiration = exp;
                cachedTokenIssuedAt = iat;
                return freshToken;
              }
              return null;
            } catch (refreshError) {
              console.warn('⚠️ Proactive refresh failed:', refreshError);
              throw refreshError;
            } finally {
              isRefreshingToken = false;
              tokenRefreshPromise = null;
            }
          })();

          try {
            const freshToken = await tokenRefreshPromise;
            if (freshToken) {
              return freshToken;
            }
          } catch {
            // Refresh failed, but token still has time left - use cached token
            if (timeUntilExpiration > minValidTime) {
              return cachedToken;
            }
          }
        }

        // If another call is already refreshing, wait for it to complete
        if (isRefreshingToken || tokenRefreshPromise) {
          // Another call is already refreshing - wait for refresh to complete
          // This ensures we get a fresh token instead of potentially expired cached token
          if (!tokenRefreshPromise) {
            isRefreshingToken = false;
            // Fall through to get new token
          } else {
            let refreshSucceeded = false;
            try {
              const refreshedToken = await tokenRefreshPromise;
              refreshSucceeded = !!refreshedToken;
            } catch (refreshError) {
              console.warn('Token refresh failed while waiting:', refreshError);
            }

            // If refresh succeeded and we have cached token, return it immediately
            // Otherwise, check if cached token is still valid (at least 5 minutes left)
            if (cachedToken) {
              if (refreshSucceeded) {
                return cachedToken;
              }
              const currentTimeUntilExpiration = cachedTokenExpiration
                ? cachedTokenExpiration - Date.now()
                : 0;
              if (currentTimeUntilExpiration > 5 * 60 * 1000) {
                return cachedToken;
              }
            }
            // Fall through to get new token if refresh failed or token is expired
          }
        } else if (timeUntilExpiration > 0) {
          // Token still valid (less than 5 min but refresh already happened or not needed)
          // Just return cached token to avoid unnecessary calls
          return cachedToken;
        } else {
          // Token expired (less than 25% of lifetime or negative), clear cache
          cachedToken = null;
          cachedTokenExpiration = null;
          cachedTokenIssuedAt = null;
        }
      }

      // Cache is empty or expired, get token from Clerk
      // Check if another call is already fetching the token
      if (tokenRefreshPromise) {
        // Wait for existing fetch to complete
        try {
          const token = await tokenRefreshPromise;
          if (token) {
            return token;
          }
        } catch (error) {
          // If the promise rejected, clear it and try again
          tokenRefreshPromise = null;
          isRefreshingToken = false;
          throw error;
        }
        // If it returned null, clear it and continue to create a new one
        tokenRefreshPromise = null;
      }

      // Create promise synchronously before any await to prevent race conditions
      // This ensures that concurrent calls will see the promise and wait for it
      isRefreshingToken = true;
      // Box avoids TS definite-assignment on self-referential async IIFE (same runtime as before)
      const promiseBox: { current: Promise<string | null> | null } = { current: null };
      promiseBox.current = (async (): Promise<string | null> => {
        try {
          // Note: Even with skipCache: false, Clerk may make a network call on first use or for validation
          // This is why we use our own cache to avoid unnecessary calls
          const token = await window.Clerk?.session?.getToken({ skipCache: false });
          if (!token) {
            throw new Error('No authentication token available');
          }

          // Update cache immediately to avoid future Clerk calls
          cachedToken = token;
          const { exp, iat } = getTokenTiming(token);
          cachedTokenExpiration = exp;
          cachedTokenIssuedAt = iat;

          // Check if we should proactively refresh (even though we just got it)
          if (shouldRefreshToken(token)) {
            try {
              const freshToken = await window.Clerk?.session?.getToken({ skipCache: true });
              if (freshToken) {
                cachedToken = freshToken;
                const { exp: freshExp, iat: freshIat } = getTokenTiming(freshToken);
                cachedTokenExpiration = freshExp;
                cachedTokenIssuedAt = freshIat;
                return freshToken;
              }
            } catch (refreshError) {
              console.warn('⚠️ Proactive refresh failed:', refreshError);
              // Return the token we got
            }
          }

          return token;
        } catch (error) {
          // Clear promise on error so retry can work
          if (tokenRefreshPromise === promiseBox.current) {
            tokenRefreshPromise = null;
            isRefreshingToken = false;
          }
          throw error;
        }
      })();

      const currentPromise = promiseBox.current;

      // Assign the promise so concurrent callers can see it
      // This must happen synchronously before any await to prevent race conditions
      tokenRefreshPromise = currentPromise;

      // Wait for the token fetch to complete
      try {
        const token = await currentPromise;
        if (!token) {
          throw new Error('No authentication token available');
        }

        // Clear the promise after a short delay to allow concurrent callers to get the token
        // Only clear if this is still the current promise (not replaced by another refresh)
        setTimeout(() => {
          if (tokenRefreshPromise === currentPromise) {
            tokenRefreshPromise = null;
            isRefreshingToken = false;
          }
        }, 100);

        return token;
      } catch (error) {
        // Clear promise on error
        if (tokenRefreshPromise === currentPromise) {
          tokenRefreshPromise = null;
          isRefreshingToken = false;
        }
        throw error;
      }
    } catch (error) {
      console.error('❌ Failed to get auth token:', error);
      // Clear cache on error
      cachedToken = null;
      cachedTokenExpiration = null;
      cachedTokenIssuedAt = null;
      throw new Error('Authentication token unavailable. Please sign in again.');
    }
  }
  throw new Error('Clerk not initialized');
};

// Clear token cache (useful for logout or session changes)
export const clearTokenCache = (): void => {
  cachedToken = null;
  cachedTokenExpiration = null;
  cachedTokenIssuedAt = null;
};

// Get authorization headers with JWT token (uses cached token by default)
export const getAuthHeaders = async (): Promise<AuthHeaders> => {
  try {
    const token = await getAuthToken(false); // Use cached token - reduce Clerk API calls
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  } catch (error: unknown) {
    // If Clerk isn't ready or token can't be obtained, throw a more descriptive error
    if (
      error instanceof Error &&
      error.message &&
      error.message.includes('Clerk not initialized')
    ) {
      throw new Error('Authentication not ready. Please wait a moment and try again.');
    }
    throw error;
  }
};

/**
 * Clerk session tokens last about 60s. Chat, chart, confirm, conversation,
 * and memory calls skip the in-memory cache and ask Clerk for a new token.
 */
export const getFreshAuthHeaders = async (): Promise<AuthHeaders> => {
  try {
    const token = await getAuthToken(true);
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      error.message.includes('Clerk not initialized')
    ) {
      throw new Error('Authentication not ready. Please wait a moment and try again.');
    }
    throw error;
  }
};

/** A new token from Clerk, shared by every request that was refused at the same time. */
const refreshAfterRefusal = (): Promise<string | null> => {
  if (isRefreshingToken && tokenRefreshPromise) return tokenRefreshPromise;

  isRefreshingToken = true;
  tokenRefreshPromise = (async () => {
    try {
      const freshToken = (await window.Clerk?.session?.getToken({ skipCache: true })) ?? null;
      if (freshToken) {
        cachedToken = freshToken;
        const { exp, iat } = getTokenTiming(freshToken);
        cachedTokenExpiration = exp;
        cachedTokenIssuedAt = iat;
      }
      return freshToken;
    } catch (refreshError) {
      console.error('Token refresh failed:', refreshError);
      clearTokenCache();
      throw refreshError;
    } finally {
      isRefreshingToken = false;
      tokenRefreshPromise = null;
    }
  })();
  return tokenRefreshPromise;
};

/**
 * On a 401/403: get a new token and retry the request once. Primary refresh
 * happens earlier, in getAuthToken(); this covers a token that expired on the way.
 *
 * Never navigates. A refusal does not mean "signed out": the API gateway also
 * answers 403 for a route it does not have (yet), as it does for a short while
 * after a deploy. Sending a signed-in user to /login brings them straight back
 * here, and the page reloads for ever. When the session really has ended, Clerk
 * says so and ProtectedRoute shows the sign-in page.
 */
export const handleApiError = async <T>(
  error: unknown,
  retryFn?: () => Promise<T>,
): Promise<T | undefined> => {
  const status = isApiError(error) ? error.status : undefined;
  if (status !== 401 && status !== 403) throw error;

  let token: string | null;
  try {
    token = await refreshAfterRefusal();
  } catch {
    // Clerk could not be reached: the request failed, the session may be fine.
    throw error;
  }
  if (!token) throw new Error('Session expired. Please sign in again.');

  // A second refusal, or any other failure of the retry, belongs to this one request.
  if (retryFn) return retryFn();
  throw error;
};
