import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/app/AppLayout';
import { navItems } from '@/app/navItems';
import { AuthContext, type AuthContextValue } from '@/contexts/useAuth';
import { ThemeProvider } from '@/contexts/ThemeContext';

const SIGNED_IN: AuthContextValue = {
  user: { id: 'user_test', name: 'Alex Morgan' },
  loading: false,
  isAuthenticated: true,
  logout: async () => {},
};

function renderLayout(path = '/overview', auth: AuthContextValue = SIGNED_IN) {
  return render(
    <ThemeProvider>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<AppLayout userMenu={<span data-testid="user-menu">A</span>} />}>
              <Route path="/overview" element={<p>Overview page</p>} />
              <Route path="/spending" element={<p>Spending page</p>} />
            </Route>
            <Route path="/login" element={<p>Login page</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </ThemeProvider>,
  );
}

describe('AppLayout', () => {
  it('renders the page inside the shell with the supplied account menu', () => {
    renderLayout();
    expect(screen.getByText('Overview page')).toBeInTheDocument();
    // One in the desktop header, one in the mobile header.
    expect(screen.getAllByTestId('user-menu')).toHaveLength(2);
  });

  it('keeps hide-amounts and theme controls in both the desktop and the mobile header', () => {
    renderLayout();
    const header = screen.getByRole('navigation', { name: 'Main' });
    expect(within(header).getAllByRole('button', { name: 'Hide amounts' })).toHaveLength(2);
    expect(within(header).getAllByRole('button', { name: /^Theme:/ })).toHaveLength(2);
  });

  it('offers every page in the mobile bottom bar with a 52px touch target', () => {
    renderLayout();
    const bar = screen.getByRole('navigation', { name: 'Pages' });
    const buttons = within(bar).getAllByRole('button');
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(navItems.map((item) => item.label));
    for (const button of buttons) expect(button).toHaveClass('min-h-[52px]');
  });

  it('marks the current page and navigates from the bottom bar', () => {
    renderLayout();
    const bar = screen.getByRole('navigation', { name: 'Pages' });
    expect(within(bar).getByRole('button', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(within(bar).getByRole('button', { name: 'Spending' }));
    expect(screen.getByText('Spending page')).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Spending' })).toHaveAttribute('aria-current', 'page');
    expect(within(bar).getByRole('button', { name: 'Overview' })).not.toHaveAttribute('aria-current');
  });

  it('still sends signed-out visitors to the login page', () => {
    renderLayout('/overview', { ...SIGNED_IN, user: null, isAuthenticated: false });
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });
});
