/**
 * DEV-only: make the app believe it is signed in and point every API call at
 * the fixture layer. Called once by DevApp before anything renders.
 */
import { API_CONFIG } from '@/lib/api/client';
import type { AuthContextValue } from '@/contexts/useAuth';
import { FIXTURE_API_BASE, createFixtureFetch } from '@/dev/fixtureFetch';
import { FIXTURES } from '@/dev/fixtures';

/** Invented person shown in the preview. Never real user data. */
export const DEV_USER = {
  id: 'user_dev_preview',
  email: 'alex.morgan@example.com',
  name: 'Alex Morgan',
  firstName: 'Alex',
  lastName: 'Morgan',
};

export const DEV_SIGNED_IN: AuthContextValue = {
  user: DEV_USER,
  loading: false,
  isAuthenticated: true,
  logout: async () => {},
};

export const DEV_SIGNED_OUT: AuthContextValue = {
  user: null,
  loading: false,
  isAuthenticated: false,
  logout: async () => {},
};

/** Unsigned token shaped like a JWT that expires far in the future, so the token cache is happy. */
function fakeToken(): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const now = Math.floor(Date.now() / 1000);
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ sub: DEV_USER.id, iat: now, exp: now + 86400 })}.dev`;
}

let installed = false;

export function installDevEnvironment(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  // Every service builds its URL from API_CONFIG, so no request can reach a real backend.
  API_CONFIG.BASE_URL = FIXTURE_API_BASE;

  const token = fakeToken();
  window.Clerk = { session: { getToken: async () => token } };

  const realFetch = window.fetch.bind(window);
  window.fetch = createFixtureFetch(FIXTURES, { passthrough: realFetch, delayMs: 60 });
}
