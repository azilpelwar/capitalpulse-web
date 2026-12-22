import type { ReactNode } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { UserButton } from '@clerk/clerk-react';
import { BrandMark } from '@/design/BrandMark';
import { AppIcon } from '@/design/Icons';
import { ThemeToggle } from '@/design/ThemeToggle';
import { HideAmountsToggle } from '@/design/HideAmountsToggle';
import { useHideAmountsShortcut } from '@/hooks/useHideAmountsShortcut';
import { ProtectedRoute } from '@/app/ProtectedRoute';
import { navIdFromPathname, navItems, type NavItem } from '@/app/navItems';
import { useAskAi } from '@/features/chat/session/askAi';
import { AskAiProvider } from '@/features/chat/session/AskAiProvider';
import { AskAiDrawer } from '@/features/chat/session/AskAiDrawer';

interface AppLayoutProps {
  /**
   * Account menu in the header. Defaults to Clerk's UserButton; the DEV preview
   * (`/dev/app/...`) passes a stand-in so the shell renders without Clerk.
   */
  userMenu?: ReactNode;
}

function DefaultUserMenu({ quiet = false }: { quiet?: boolean }) {
  return (
    <UserButton
      appearance={{
        elements: quiet
          ? { avatarBox: 'w-8 h-8' }
          : {
              avatarBox: 'w-8 h-8',
              userButtonPopoverCard: 'border border-cp-border shadow-none',
              userButtonPopoverActionButton: 'hover:bg-cp-canvas',
            },
      }}
      afterSignOutUrl="/"
    />
  );
}

/**
 * App shell layout route: top nav + mobile bottom nav + <Outlet/>.
 * Nav no longer remounts per page (acceptable R13 behavioural note).
 *
 * Mobile (below `md`): the header keeps the brand, hide-amounts, theme and
 * account controls (40px targets); page navigation is the fixed bottom bar.
 */
export function AppLayout(props: AppLayoutProps = {}) {
  return (
    <ProtectedRoute>
      {/* One chat for the whole shell: it stays while the pages under it change. */}
      <AskAiProvider>
        <AppShell {...props} />
      </AskAiProvider>
    </ProtectedRoute>
  );
}

function AppShell({ userMenu }: AppLayoutProps) {
  const askAi = useAskAi();
  const drawerOpen = askAi?.open ?? false;
  // A page's own side panel (the details of a holding) uses the same place as the drawer.
  const besidePage = drawerOpen || Boolean(askAi?.sidePanel);
  const location = useLocation();
  const navigate = useNavigate();
  const currentPage = navIdFromPathname(location.pathname);
  useHideAmountsShortcut();

  const handleNavigate = (page: string) => {
    navigate(`/${page}`);
  };

  /** Ask AI opens beside the page; on the full chat page it is already the page. */
  const handleNav = (item: NavItem) => {
    if (!item.opensAskAi || !askAi) return handleNavigate(item.id);
    if (currentPage === item.id) return undefined;
    return drawerOpen ? askAi.closeDrawer() : askAi.openDrawer();
  };
  const isActive = (item: NavItem) => currentPage === item.id || Boolean(item.opensAskAi && drawerOpen);
  const pageName = navItems.find((item) => item.id === currentPage)?.label ?? 'Back';

  return (
      <div className="App min-h-screen bg-cp-canvas">
        <nav
          aria-label="Main"
          className="bg-cp-card border-b border-cp-border sticky top-0 z-50"
        >
          <div className="max-w-cp mx-auto px-4 sm:px-6">
            <div className="flex justify-between items-center gap-3 h-16">
              <button
                type="button"
                className="flex min-h-10 min-w-0 items-center gap-2.5 cursor-pointer bg-transparent border-0 p-0"
                onClick={() => handleNavigate('overview')}
              >
                <BrandMark accent="var(--cp-accent)" size={32} />
                <span className="truncate text-[19px] font-medium text-cp-text tracking-tight">
                  CapitalPulse
                </span>
              </button>

              <div className="hidden md:flex items-center gap-1">
                {navItems.map((item) => {
                  const active = isActive(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={currentPage === item.id ? 'page' : undefined}
                      aria-expanded={item.opensAskAi ? drawerOpen : undefined}
                      onClick={() => handleNav(item)}
                      className={`px-3 py-2 rounded-cp font-medium text-sm transition-colors duration-200 flex items-center gap-2 ${
                        active
                          ? 'bg-cp-accent-soft text-cp-accent'
                          : 'text-cp-muted hover:bg-cp-canvas hover:text-cp-text'
                      }`}
                    >
                      <AppIcon
                        name={item.icon}
                        size={18}
                        color={active ? 'var(--cp-accent)' : 'currentColor'}
                      />
                      <span className="hidden whitespace-nowrap lg:inline">{item.label}</span>
                    </button>
                  );
                })}

                <div className="flex items-center gap-3 pl-4 ml-4 border-l border-cp-border">
                  <HideAmountsToggle />
                  <ThemeToggle />
                  {userMenu ?? <DefaultUserMenu />}
                </div>
              </div>

              <div className="flex md:hidden shrink-0 items-center gap-2">
                <HideAmountsToggle />
                <ThemeToggle />
                <span className="flex h-10 w-10 items-center justify-center">
                  {userMenu ?? <DefaultUserMenu quiet />}
                </span>
              </div>
            </div>
          </div>
        </nav>

        <nav
          aria-label="Pages"
          className="md:hidden fixed bottom-0 left-0 right-0 bg-cp-card border-t border-cp-border z-50"
        >
          {/* LAUNCH-HIDDEN: column count follows navItems (was grid-cols-7) so hiding Family leaves no gap. */}
          <div
            className="grid gap-0 px-1 py-1.5"
            style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
          >
            {navItems.map((item) => {
              const active = isActive(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.label}
                  aria-current={currentPage === item.id ? 'page' : undefined}
                  aria-expanded={item.opensAskAi ? drawerOpen : undefined}
                  onClick={() => handleNav(item)}
                  className={`flex min-h-[52px] min-w-0 flex-col items-center justify-center px-0 py-1.5 rounded-cp transition-colors ${
                    active ? 'text-cp-accent bg-cp-accent-soft' : 'text-cp-muted'
                  }`}
                >
                  <AppIcon
                    name={item.icon}
                    size={20}
                    color={active ? 'var(--cp-accent)' : 'currentColor'}
                  />
                  <span className="mt-1 max-w-full truncate text-[10px] leading-3 font-medium tracking-tight">
                    {item.shortLabel ?? item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* From 1440px the drawer is docked (420px) and the page gives up that width, which still leaves it 1020px; below that it lies over the page. */}
        <div className={`pb-20 md:pb-0 ${besidePage ? 'min-[1440px]:pr-[420px]' : ''}`}>
          <Outlet />
        </div>

        <AskAiDrawer
          pageName={pageName}
          onExpand={() => {
            askAi?.closeDrawer();
            handleNavigate('chat');
          }}
        />
      </div>
  );
}
