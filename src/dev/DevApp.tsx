/**
 * DEV-only preview: the real pages inside the real AppLayout, with fixture
 * data and no Clerk. Served under `/dev/app/...`; production builds do not
 * import this module (see the `import.meta.env.DEV` branch in src/main.tsx).
 *
 *   /dev/app                 index of every preview
 *   /dev/app/overview ...    signed-in pages (same list as the app: APP_PAGE_ROUTES)
 *   /dev/app/home|privacy|login|signup   public pages, signed out
 *   /dev/app/components      gallery of the shared redesign components
 *
 * The router's basename is `/dev/app`, so in-app links ("/spending",
 * "/chat?q=...") stay inside the preview.
 */
import type { ReactNode } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AmountsAware } from '@/app/AmountsAware';
import { ScrollManager } from '@/app/ScrollManager';
import { AppLayout } from '@/app/AppLayout';
import { APP_PAGE_ROUTES } from '@/app/appPages';
import { AuthContext, type AuthContextValue } from '@/contexts/useAuth';
import { CurrencyProvider } from '@/contexts/CurrencyContext';
import { PortfolioProvider } from '@/contexts/PortfolioContext';
import LandingPage from '@/features/marketing/LandingPage';
import PrivacyPage from '@/features/marketing/PrivacyPage';
import LoginPage from '@/features/auth/LoginPage';
import SignupPage from '@/features/auth/SignupPage';
import { AccountDeletedNotice } from '@/features/settings/AccountDeletedNotice';
import { ComponentGallery } from '@/dev/ComponentGallery';
import { DEV_SIGNED_IN, DEV_SIGNED_OUT, DEV_USER, installDevEnvironment } from '@/dev/devEnvironment';

installDevEnvironment();

const PUBLIC_PREVIEWS = ['/home', '/privacy', '/login', '/signup'];

function DevUserMenu() {
  return (
    <span
      title={`${DEV_USER.name} (preview)`}
      aria-label={`Account: ${DEV_USER.name}`}
      className="flex h-8 w-8 items-center justify-center rounded-full bg-cp-border text-[13px] font-medium text-cp-text"
    >
      {DEV_USER.name.charAt(0)}
    </span>
  );
}

/** Where Clerk's widget goes on the real login / signup pages. */
function AuthFormPlaceholder({ label }: { label: string }) {
  return (
    <div className="rounded-cp-md border border-dashed border-cp-border-strong bg-cp-card p-6 text-center text-sm text-cp-muted">
      {label} form (Clerk) renders here in the real app.
    </div>
  );
}

function Auth({ value, children }: { value: AuthContextValue; children: ReactNode }) {
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function DevIndex() {
  const groups: { title: string; paths: string[] }[] = [
    { title: 'App pages (signed in, fixture data)', paths: APP_PAGE_ROUTES.map((page) => page.path) },
    { title: 'Public pages (signed out)', paths: PUBLIC_PREVIEWS },
    { title: 'Shared components', paths: ['/components'] },
  ];
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 text-cp-text">
      <h1 className="text-[26px] font-medium tracking-tight">CapitalPulse preview</h1>
      <p className="mt-2 text-sm text-cp-muted">
        Real pages, invented data, no sign-in. Add <code>?scenario=empty</code> for the empty states.
      </p>
      {groups.map((group) => (
        <section key={group.title} className="mt-8">
          <h2 className="text-sm font-medium text-cp-muted">{group.title}</h2>
          <ul className="mt-2 divide-y divide-cp-border rounded-cp-md border border-cp-border bg-cp-card">
            {group.paths.map((path) => (
              <li key={path}>
                <Link to={path} className="flex min-h-11 items-center px-4 text-sm text-cp-accent hover:underline">
                  /dev/app{path}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}

export function DevApp() {
  return (
    <BrowserRouter basename="/dev/app">
      <ScrollManager />
      <CurrencyProvider>
        <Routes>
          <Route index element={<DevIndex />} />

          <Route
            element={
              <Auth value={DEV_SIGNED_IN}>
                <PortfolioProvider>
                  <AppLayout userMenu={<DevUserMenu />} />
                </PortfolioProvider>
              </Auth>
            }
          >
            {APP_PAGE_ROUTES.map((page) => (
              <Route key={page.path} path={page.path} element={page.element} />
            ))}
            <Route path="/components" element={<AmountsAware><ComponentGallery /></AmountsAware>} />
          </Route>

          <Route path="/home" element={<Auth value={DEV_SIGNED_OUT}><LandingPage /></Auth>} />
          <Route path="/privacy" element={<Auth value={DEV_SIGNED_OUT}><PrivacyPage /></Auth>} />
          <Route
            path="/login"
            element={<Auth value={DEV_SIGNED_OUT}><LoginPage authForm={<AuthFormPlaceholder label="Sign-in" />} /></Auth>}
          />
          <Route
            path="/signup"
            element={<Auth value={DEV_SIGNED_OUT}><SignupPage authForm={<AuthFormPlaceholder label="Sign-up" />} /></Auth>}
          />
          <Route path="*" element={<DevIndex />} />
        </Routes>
        <AccountDeletedNotice />
      </CurrencyProvider>
    </BrowserRouter>
  );
}
