import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { UserButton } from '@clerk/clerk-react';
import { BrandMark } from '@/design/BrandMark';
import { AppIcon } from '@/design/Icons';
import { ThemeToggle } from '@/design/ThemeToggle';
import { HideAmountsToggle } from '@/design/HideAmountsToggle';
import { useHideAmountsShortcut } from '@/hooks/useHideAmountsShortcut';
import { ProtectedRoute } from '@/app/ProtectedRoute';
import { navIdFromPathname, navItems } from '@/app/navItems';

/**
 * App shell layout route: top nav + mobile bottom nav + <Outlet/>.
 * Nav no longer remounts per page (acceptable R13 behavioural note).
 */
export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const currentPage = navIdFromPathname(location.pathname);
  useHideAmountsShortcut();

  const handleNavigate = (page: string) => {
    navigate(`/${page}`);
  };

  return (
    <ProtectedRoute>
      <div className="App min-h-screen bg-cp-canvas">
        <nav className="bg-cp-card border-b border-cp-border sticky top-0 z-50">
          <div className="max-w-cp mx-auto px-6">
            <div className="flex justify-between items-center h-16">
              <button
                type="button"
                className="flex items-center gap-2.5 cursor-pointer bg-transparent border-0 p-0"
                onClick={() => handleNavigate('overview')}
              >
                <BrandMark accent="var(--cp-accent)" size={32} />
                <span className="text-[19px] font-medium text-cp-text tracking-tight">
                  CapitalPulse
                </span>
              </button>

              <div className="hidden md:flex items-center gap-1">
                {navItems.map((item) => {
                  const active = currentPage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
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
                      <span className="hidden lg:inline">{item.label}</span>
                    </button>
                  );
                })}

                <div className="flex items-center gap-3 pl-4 ml-4 border-l border-cp-border">
                  <HideAmountsToggle />
                  <HideAmountsToggle />
                <ThemeToggle />
                  <UserButton
                    appearance={{
                      elements: {
                        avatarBox: 'w-8 h-8',
                        userButtonPopoverCard: 'border border-cp-border shadow-none',
                        userButtonPopoverActionButton: 'hover:bg-cp-canvas',
                      },
                    }}
                    afterSignOutUrl="/"
                  />
                </div>
              </div>

              <div className="flex md:hidden items-center gap-3">
                <ThemeToggle />
                <UserButton
                  appearance={{
                    elements: {
                      avatarBox: 'w-8 h-8',
                    },
                  }}
                  afterSignOutUrl="/"
                />
              </div>
            </div>
          </div>
        </nav>

        <div className="md:hidden fixed bottom-0 left-0 right-0 bg-cp-card border-t border-cp-border z-50">
          {/* LAUNCH-HIDDEN: column count follows navItems (was grid-cols-7) so hiding Family leaves no gap. */}
          <div
            className="grid gap-0.5 px-1 py-1.5"
            style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
          >
            {navItems.map((item) => {
              const active = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`flex flex-col items-center justify-center py-2 rounded-cp transition-colors ${
                    active ? 'text-cp-accent bg-cp-accent-soft' : 'text-cp-muted'
                  }`}
                >
                  <AppIcon
                    name={item.icon}
                    size={18}
                    color={active ? 'var(--cp-accent)' : 'currentColor'}
                  />
                  <span className="text-[10px] mt-1 font-medium">{item.label.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pb-20 md:pb-0">
          <Outlet />
        </div>
      </div>
    </ProtectedRoute>
  );
}
