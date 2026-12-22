import { BrowserRouter as Router } from 'react-router-dom';
import { AuthProvider } from '@/contexts/AuthContext';
import { PortfolioProvider } from '@/contexts/PortfolioContext';
import { CurrencyProvider } from '@/contexts/CurrencyContext';
import { ScrollManager } from '@/app/ScrollManager';
import { AppRoutes } from '@/app/routes';
import { AccountDeletedNotice } from '@/features/settings/AccountDeletedNotice';

function App() {
  return (
    <Router>
      <ScrollManager />
      <AuthProvider>
        <CurrencyProvider>
          <PortfolioProvider>
            <AppRoutes />
            <AccountDeletedNotice />
          </PortfolioProvider>
        </CurrencyProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
