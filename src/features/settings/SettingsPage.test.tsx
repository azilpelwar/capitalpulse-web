import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SettingsPage from '@/features/settings/SettingsPage';
import { AuthContext, type AuthContextValue } from '@/contexts/useAuth';
import { CurrencyProvider } from '@/contexts/CurrencyContext';

vi.mock('@/services/spending', () => ({
  spendingService: {
    listWidgetTokens: vi.fn().mockResolvedValue({ tokens: [] }),
    createWidgetToken: vi.fn(),
    revokeWidgetToken: vi.fn(),
  },
}));

vi.mock('@/features/iphone/IphoneCapturePanel', () => ({
  IphoneCapturePanel: () => <section>iPhone: Apple Pay taps and bank texts</section>,
}));

vi.mock('@/features/settings/MemoriesSection', () => ({
  MemoriesSection: () => <section>What the assistant remembers</section>,
}));

const auth: AuthContextValue = {
  user: { id: 'u1', name: 'Test User', email: 'test@example.com' },
  loading: false,
  logout: async () => undefined,
  isAuthenticated: true,
};

function renderPage() {
  return render(
    <AuthContext.Provider value={auth}>
      <CurrencyProvider>
        <MemoryRouter initialEntries={['/settings']}>
          <SettingsPage />
        </MemoryRouter>
      </CurrencyProvider>
    </AuthContext.Provider>,
  );
}

describe('SettingsPage (launch)', () => {
  it('shows the read-only profile and memories', () => {
    renderPage();
    expect(screen.getByText('Test User')).toBeInTheDocument();
    expect(screen.getByText('test@example.com')).toBeInTheDocument();
    expect(screen.getByText('What the assistant remembers')).toBeInTheDocument();
  });

  it('has the default currency setting', () => {
    renderPage();
    expect(screen.getByRole('radiogroup', { name: 'Default currency' })).toBeInTheDocument();
  });

  it('has the fridge tablet and phone widget links section', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: /Fridge tablet & phone widget/ })).toBeInTheDocument();
  });

  // LAUNCH-HIDDEN: these assert the controls whose saves are still TODO stay off screen.
  it('hides settings that do not save', () => {
    renderPage();
    expect(screen.queryByRole('button', { name: /edit profile/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /change password/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Preferences')).not.toBeInTheDocument();
    expect(screen.queryByText('Notifications')).not.toBeInTheDocument();
    expect(screen.queryByText('Data & Privacy')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete account/i })).not.toBeInTheDocument();
  });
});
