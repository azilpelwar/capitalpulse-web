import { cloneElement, useState, type ReactElement } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import OverviewPage from '@/features/overview/OverviewPage';
import PortfolioPage from '@/features/portfolio/PortfolioPage';
import ConnectionsPage from '@/features/connections/ConnectionsPage';
// LAUNCH-HIDDEN: Family view is UI-only (no backend). Restore this import and the /family route.
// import FamilyPage from '@/features/family/FamilyPage';
import { ChatPage } from '@/features/chat/ChatPage';
import SettingsPage from '@/features/settings/SettingsPage';
import SpendingPage from '@/features/spending/SpendingPage';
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
import { useAmountsHidden } from '@/contexts/useAmountsHidden';

function PublicApp() {
  const [currentPage, setCurrentPage] = useState('landing');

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

/**
 * Re-renders a page when "hide amounts" flips. The money formatters read the
 * flag directly, so a fresh render is all a page needs; cloning gives the page
 * a new props object so React does not bail out on the stable route element.
 */
function AmountsAware({ children }: { children: ReactElement }) {
  useAmountsHidden();
  return cloneElement(children);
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
        <Route path="/overview" element={<AmountsAware><OverviewPage /></AmountsAware>} />
        <Route path="/portfolio" element={<AmountsAware><PortfolioPage /></AmountsAware>} />
        <Route path="/connections" element={<AmountsAware><ConnectionsPage /></AmountsAware>} />
        {/* LAUNCH-HIDDEN: Family view is UI-only (no backend); /family redirects to /overview below. */}
        {/* <Route path="/family" element={<FamilyPage />} /> */}
        <Route path="/chat" element={<AmountsAware><ChatPage /></AmountsAware>} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/spending" element={<AmountsAware><SpendingPage /></AmountsAware>} />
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
