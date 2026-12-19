import { describe, expect, it } from 'vitest';
import { navIdFromPathname, navItems } from '@/app/navItems';

describe('navItems (launch)', () => {
  it('keeps working destinations and hides Family (LAUNCH-HIDDEN)', () => {
    expect(navItems.map((item) => item.id)).toEqual([
      'overview',
      'portfolio',
      'spending',
      'connections',
      'chat',
      'settings',
    ]);
  });

  it('maps /spending to the Spending nav item', () => {
    expect(navIdFromPathname('/spending')).toBe('spending');
  });

  it('maps /connections and the old /brokers and /bank-accounts paths to Connections', () => {
    expect(navIdFromPathname('/connections')).toBe('connections');
    expect(navIdFromPathname('/brokers')).toBe('connections');
    expect(navIdFromPathname('/bank-accounts')).toBe('connections');
  });

  it('maps the old /family path to overview', () => {
    expect(navIdFromPathname('/family')).toBe('overview');
  });
});
