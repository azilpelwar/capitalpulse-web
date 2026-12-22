import { useLayoutEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
// LAUNCH-HIDDEN: Family view is UI-only (no backend). Restore this import and the /family route.
// import FamilyPage from '@/features/family/FamilyPage';
import KioskPage from '@/features/spending/KioskPage';
import IphoneSetupPage from '@/features/iphone/IphoneSetupPage';
import LandingPage from '@/features/marketing/LandingPage';
import WaitlistPage from '@/features/marketing/WaitlistPage';
import PrivacyPage from '@/features/marketing/PrivacyPage';
import LoginPage from '@/features/auth/LoginPage';
import SignupPage from '@/features/auth/SignupPage';
import OAuthCallback from '@/features/brokers/KiteOAuthCallback';
import GmailCallbackPage from '@/features/gmail/GmailCallbackPage';
import { AppLayout } from '@/app/AppLayout';
import { AmountsAware } from '@/app/AmountsAware';
import { APP_PAGE_ROUTES } from '@/app/appPages';

function PublicApp() {
  const [currentPage, setCurrentPage] = useState('landing');

  // Landing and waitlist swap without a route change, so start the new one at the top here.
  const shownPage = useRef(currentPage);
  useLayoutEffect(() => {
    if (shownPage.current === currentPage) return;
    shownPage.current = currentPage;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [currentPage]);

  const handleNavigate = (page: string) => {
    if (page === 'waitlist') {
      setCurrentPage('waitlist');
    }
  };

  if (currentPage === 'waitlist') {
    return <WaitlistPage onBack={() => setCurrentPage('landing')} />;
  }

  return <LandingPage onNavigate={handleNavigate} />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<PublicApp />} />
      {/* Public, no Clerk: privacy policy (linked from the footer and the Google OAuth consent screen). */}
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />

      <Route element={<AppLayout />}>
        {APP_PAGE_ROUTES.map((page) => (
          <Route key={page.path} path={page.path} element={page.element} />
        ))}
      </Route>

      {/* Public, no Clerk: read-only spending display authenticated by a widget token. */}
      <Route path="/kiosk" element={<AmountsAware><KioskPage /></AmountsAware>} />
      {/* Public, no Clerk: iPhone setup opened from the Settings QR code; the code rides in the #fragment. */}
      <Route path="/iphone-setup" element={<IphoneSetupPage />} />

      <Route path="/dashboard" element={<Navigate to="/overview" replace />} />
      <Route path="/analytics" element={<Navigate to="/overview" replace />} />
      {/* Brokers and Bank Accounts were merged into Connections. */}
      <Route path="/brokers" element={<Navigate to="/connections" replace />} />
      <Route path="/bank-accounts" element={<Navigate to="/connections" replace />} />
      {/* LAUNCH-HIDDEN: old /family links land on Overview until the family backend exists. */}
      <Route path="/family" element={<Navigate to="/overview" replace />} />

      <Route path="/auth/broker/callback" element={<OAuthCallback />} />
      {/* Google sends the user back here after allowing Gmail access (bank alert emails). */}
      <Route path="/auth/gmail/callback" element={<GmailCallbackPage />} />
    </Routes>
  );
}
