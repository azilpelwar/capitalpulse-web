import type { AppIconName } from '@/design/Icons';

export interface NavItem {
  id: string;
  label: string;
  icon: AppIconName;
}

export const navItems: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: 'overview' },
  { id: 'portfolio', label: 'Holdings', icon: 'holdings' },
  { id: 'brokers', label: 'Brokers', icon: 'brokers' },
  { id: 'bank-accounts', label: 'Bank Accounts', icon: 'bank' },
  { id: 'spending', label: 'Spending', icon: 'receipt' },
  // LAUNCH-HIDDEN: Family view is UI-only (data fetch + add member are TODOs, no backend). Restore with the /family route in routes.tsx.
  // { id: 'family', label: 'Family', icon: 'family' },
  { id: 'chat', label: 'AI Chat', icon: 'chat' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

/** Derive active nav id from pathname (replaces currentPage state). */
export function navIdFromPathname(pathname: string): string {
  if (pathname === '/overview' || pathname === '/dashboard' || pathname === '/analytics') {
    return 'overview';
  }
  if (pathname === '/portfolio') return 'portfolio';
  if (pathname === '/brokers') return 'brokers';
  if (pathname === '/bank-accounts') return 'bank-accounts';
  if (pathname === '/spending') return 'spending';
  // LAUNCH-HIDDEN: Family view (see navItems above).
  // if (pathname === '/family') return 'family';
  if (pathname === '/chat') return 'chat';
  if (pathname === '/settings') return 'settings';
  return 'overview';
}
