import type { DeleteReasonCode } from '@/services/account';

/** Chip label for each backend reason code. */
export const DELETE_REASONS: readonly { code: DeleteReasonCode; label: string }[] = [
  { code: 'missing_features', label: 'Missing something I need' },
  { code: 'data_problems', label: 'Numbers looked wrong' },
  { code: 'too_complicated', label: 'Too hard to set up' },
  { code: 'privacy_concerns', label: 'Privacy concerns' },
  { code: 'no_longer_needed', label: "Don't need it anymore" },
  { code: 'switched_service', label: 'Switched to another app' },
  { code: 'other', label: 'Something else' },
];
