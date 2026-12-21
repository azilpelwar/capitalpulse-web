import type { ReactElement } from 'react';
import OverviewPage from '@/features/overview/OverviewPage';
import PortfolioPage from '@/features/portfolio/PortfolioPage';
import ConnectionsPage from '@/features/connections/ConnectionsPage';
// LAUNCH-HIDDEN: Family view is UI-only (no backend). Restore this import and the /family entry.
// import FamilyPage from '@/features/family/FamilyPage';
import { ChatPage } from '@/features/chat/ChatPage';
import SettingsPage from '@/features/settings/SettingsPage';
import SpendingPage from '@/features/spending/SpendingPage';
import { AmountsAware } from '@/app/AmountsAware';

/**
 * Signed-in pages that render inside AppLayout. One list, shared by the real
 * routes (`routes.tsx`) and the DEV preview (`src/dev/DevApp.tsx`), so
 * `/dev/app/...` always shows the same pages as the app.
 */
export const APP_PAGE_ROUTES: readonly { path: string; element: ReactElement }[] = [
  { path: '/overview', element: <AmountsAware><OverviewPage /></AmountsAware> },
  { path: '/portfolio', element: <AmountsAware><PortfolioPage /></AmountsAware> },
  { path: '/connections', element: <AmountsAware><ConnectionsPage /></AmountsAware> },
  // LAUNCH-HIDDEN: Family view is UI-only (no backend); /family redirects to /overview in routes.tsx.
  // { path: '/family', element: <FamilyPage /> },
  { path: '/chat', element: <AmountsAware><ChatPage /></AmountsAware> },
  { path: '/settings', element: <SettingsPage /> },
  { path: '/spending', element: <AmountsAware><SpendingPage /></AmountsAware> },
];
