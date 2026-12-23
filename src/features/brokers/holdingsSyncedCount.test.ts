import { describe, expect, it } from 'vitest';
import { holdingsSyncedCount, syncAllNotice } from './holdingsSyncedCount';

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

describe('syncAllNotice', () => {
  it('reports the count when every institution updated', () => {
    expect(syncAllNotice({ success: true, total_holdings_synced: 43 })).toBe('Synced 43 holding(s).');
  });

  it('names an institution that was not updated, also when others were', () => {
    expect(
      syncAllNotice({ success: true, total_holdings_synced: 43, items_failed: 1, failed: [{ institution: 'Some Bank', needsLogin: true }] }),
    ).toBe('Synced 43 holding(s). Not updated: Some Bank needs a new sign-in.');
  });

  it('never says synced when nothing was updated', () => {
    const notice = syncAllNotice({
      success: false,
      items_failed: 2,
      failed: [{ institution: 'A', needsLogin: true }, { institution: 'B' }],
    });
    expect(notice).toBe('Nothing was updated. A needs a new sign-in. B could not be reached. Try again in a minute.');
    expect(syncAllNotice(undefined)).toBe("The holdings sync didn't finish. Try again in a minute.");
  });
});
