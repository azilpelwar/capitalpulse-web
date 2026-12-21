/** Mirrors the backend's /spending/capture-tokens and /spending/capture/review (docs/IPHONE_CAPTURE.md). */
export interface CaptureTokenInfo {
  id: string;
  label: string;
  createdAt: string | null;
  lastUsedAt: string | null;
}

export interface CreatedCaptureToken {
  id: string;
  token: string;
  label: string;
  createdAt: string | null;
}

export interface CaptureReviewItem {
  id: string;
  kind: 'wallet' | 'sms';
  text: string;
  receivedAt: string | null;
}

/** Path the Shortcut posts to, under the API base URL. */
export const CAPTURE_PATH = '/spending/capture';
export const CAPTURE_HEADER = 'X-Capture-Token';

/** GET /spending/capture-tokens: the phone tokens plus the shared Shortcut's iCloud link (null until the owner sets it). */
export interface CaptureSetup {
  tokens: CaptureTokenInfo[];
  shortcutUrl: string | null;
}

const SHORTCUT_PREFIX = 'https://www.icloud.com/shortcuts/';
const SHORTCUT_ID = /^[A-Za-z0-9]{8,64}$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** Only iCloud Shortcut links are ever opened. */
export function shortcutIdFromUrl(url: string | null | undefined): string | null {
  if (!url?.startsWith(SHORTCUT_PREFIX)) return null;
  const id = url.slice(SHORTCUT_PREFIX.length).replace(/\/$/, '');
  return SHORTCUT_ID.test(id) ? id : null;
}

export function shortcutUrlFromId(id: string): string {
  return `${SHORTCUT_PREFIX}${id}`;
}

/**
 * Link for the QR code: opens /iphone-setup on the phone with the setup code
 * and Shortcut id in the #fragment, which browsers never send to a server.
 */
export function phoneSetupLink(origin: string, token: string, shortcutUrl: string | null): string {
  const params = new URLSearchParams({ c: token });
  const id = shortcutIdFromUrl(shortcutUrl);
  if (id) params.set('s', id);
  return `${origin.replace(/\/$/, '')}/iphone-setup#${params.toString()}`;
}

/** Reads the #fragment of /iphone-setup. Bad values are dropped. */
export function parsePhoneSetupHash(hash: string): { code: string | null; shortcutUrl: string | null } {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const code = params.get('c');
  const id = params.get('s');
  return {
    code: code && TOKEN.test(code) ? code : null,
    shortcutUrl: id && SHORTCUT_ID.test(id) ? shortcutUrlFromId(id) : null,
  };
}
