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
