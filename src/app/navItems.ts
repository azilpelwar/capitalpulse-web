import type { AppIconName } from '@/design/Icons';

export interface NavItem {
  id: string;
  label: string;
  /** Label under the icon in the mobile bottom bar, when `label` is too long for a 360px screen. */
  shortLabel?: string;
  icon: AppIconName;
}

export const navItems: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: 'overview' },
  { id: 'portfolio', label: 'Holdings', icon: 'holdings' },
  { id: 'spending', label: 'Spending', icon: 'receipt' },
  // One place for every linked account (brokers, banks, cards); replaces Brokers and Bank Accounts.
  { id: 'connections', label: 'Connections', icon: 'brokers' },
  // LAUNCH-HIDDEN: Family view is UI-only (data fetch + add member are TODOs, no backend). Restore with the /family route in routes.tsx.
  // { id: 'family', label: 'Family', icon: 'family' },
  { id: 'chat', label: 'AI Chat', shortLabel: 'AI', icon: 'chat' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

/** Derive active nav id from pathname (replaces currentPage state). */
export function navIdFromPathname(pathname: string): string {
  if (pathname === '/overview' || pathname === '/dashboard' || pathname === '/analytics') {
    return 'overview';
  }
  if (pathname === '/portfolio') return 'portfolio';
  if (pathname === '/connections' || pathname === '/brokers' || pathname === '/bank-accounts') {
    return 'connections';
  }
  if (pathname === '/spending') return 'spending';
  // LAUNCH-HIDDEN: Family view (see navItems above).
  // if (pathname === '/family') return 'family';
  if (pathname === '/chat') return 'chat';
  if (pathname === '/settings') return 'settings';
  return 'overview';
}
