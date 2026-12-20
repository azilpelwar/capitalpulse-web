import { describe, expect, it } from 'vitest';
import { holdingsSyncedCount } from './holdingsSyncedCount';

describe('holdingsSyncedCount', () => {
  it('reads sync_holdings counts (was always 0 on the Sync result)', () => {
    expect(holdingsSyncedCount({ success: true, holdingsSynced: 43, sync: { holdingsSynced: 43 } })).toBe(43);
    expect(holdingsSyncedCount({ success: true, sync: { holdingsSynced: 12 } })).toBe(12);
  });

  it('reads the sync_all total', () => {
    expect(holdingsSyncedCount({ success: true, total_holdings_synced: 7 })).toBe(7);
  });

  it('counts a holdings array when one is returned', () => {
    expect(holdingsSyncedCount({ success: true, holdings: [{}, {}] })).toBe(2);
  });

  it('is 0 for no response', () => {
    expect(holdingsSyncedCount(undefined)).toBe(0);
  });
});
