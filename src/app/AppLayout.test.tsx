import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/app/AppLayout';
import { navItems } from '@/app/navItems';
import { AuthContext, type AuthContextValue } from '@/contexts/useAuth';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { CurrencyProvider } from '@/contexts/CurrencyContext';
import { InsightCard } from '@/design/InsightCard';
import { useAskAiItems } from '@/features/chat/session/askAi';

const SIGNED_IN: AuthContextValue = {
  user: { id: 'user_test', name: 'Alex Morgan' },
  loading: false,
  isAuthenticated: true,
  logout: async () => {},
};

function SpendingStub() {
  useAskAiItems([
    { label: 'Section', value: 'Activity' },
    { label: 'Category', value: 'Groceries' },
  ]);
  return <p>Spending page</p>;
}

function renderLayout(path = '/overview', auth: AuthContextValue = SIGNED_IN) {
  return render(
    <ThemeProvider>
      <CurrencyProvider>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<AppLayout userMenu={<span data-testid="user-menu">A</span>} />}>
              <Route
                path="/overview"
                element={
                  <>
                    <p>Overview page</p>
                    <InsightCard title="Three holdings carry most of it" sentence="Worth a look." askAi="Is that too concentrated?" />
                  </>
                }
              />
              <Route path="/spending" element={<SpendingStub />} />
              <Route path="/chat" element={<p>Full chat page</p>} />
            </Route>
            <Route path="/login" element={<p>Login page</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
      </CurrencyProvider>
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

  describe('Ask AI', () => {
    beforeEach(() => window.localStorage.clear());

    const openFromTopBar = () => {
      const header = screen.getByRole('navigation', { name: 'Main' });
      fireEvent.click(within(header).getByRole('button', { name: 'Ask AI' }));
      return screen.getByTestId('ask-ai-drawer');
    };

    it('opens beside the page instead of leaving it, and closes again', () => {
      renderLayout();
      expect(screen.queryByTestId('ask-ai-drawer')).not.toBeInTheDocument();
      const drawer = openFromTopBar();
      expect(screen.getByText('Overview page')).toBeInTheDocument();
      expect(within(drawer).getByText('AI can make mistakes. Not financial advice.')).toBeInTheDocument();
      const header = screen.getByRole('navigation', { name: 'Main' });
      expect(within(header).getByRole('button', { name: 'Ask AI' })).toHaveAttribute('aria-expanded', 'true');
      fireEvent.click(within(drawer).getByRole('button', { name: 'Close Ask AI' }));
      expect(screen.queryByTestId('ask-ai-drawer')).not.toBeInTheDocument();
    });

    it('is a tab of the phone bottom bar, with the page name on the way back', () => {
      renderLayout('/spending');
      const bar = screen.getByRole('navigation', { name: 'Pages' });
      fireEvent.click(within(bar).getByRole('button', { name: 'Ask AI' }));
      const drawer = screen.getByTestId('ask-ai-drawer');
      fireEvent.click(within(drawer).getByRole('button', { name: 'Spending' }));
      expect(screen.queryByTestId('ask-ai-drawer')).not.toBeInTheDocument();
      expect(screen.getByText('Spending page')).toBeInTheDocument();
    });

    it('says what it is looking at, follows the page, and can be told not to use it', () => {
      renderLayout('/spending');
      const drawer = openFromTopBar();
      const chip = within(drawer).getByTestId('looking-at');
      expect(chip).toHaveTextContent('Looking at Spending · Activity · Groceries');
      fireEvent.click(within(chip).getByRole('button', { name: 'Don’t use' }));
      expect(chip).toHaveTextContent('Not using what you have open');
      fireEvent.click(within(chip).getByRole('button', { name: 'Use it' }));

      const header = screen.getByRole('navigation', { name: 'Main' });
      fireEvent.click(within(header).getByRole('button', { name: 'Overview' }));
      expect(screen.getByText('Overview page')).toBeInTheDocument();
      expect(within(screen.getByTestId('ask-ai-drawer')).getByTestId('looking-at')).toHaveTextContent(/^Looking at Overview/);
    });

    it('keeps the unsent question across pages and a reload, on this device', () => {
      const first = renderLayout();
      fireEvent.change(within(openFromTopBar()).getByRole('textbox'), { target: { value: 'How much did I' } });
      const header = screen.getByRole('navigation', { name: 'Main' });
      fireEvent.click(within(header).getByRole('button', { name: 'Spending' }));
      expect(within(screen.getByTestId('ask-ai-drawer')).getByRole('textbox')).toHaveValue('How much did I');
      first.unmount();

      renderLayout();
      expect(within(openFromTopBar()).getByRole('textbox')).toHaveValue('How much did I');
    });

    it('takes an insight card question into the composer without sending it', () => {
      renderLayout();
      fireEvent.click(screen.getByRole('link', { name: 'Ask AI' }));
      const drawer = screen.getByTestId('ask-ai-drawer');
      expect(screen.getByText('Overview page')).toBeInTheDocument();
      expect(within(drawer).getByRole('textbox')).toHaveValue('Is that too concentrated?');
      expect(within(drawer).queryByTestId('asked-on')).not.toBeInTheDocument();
    });

    it('opens the full chat page from the drawer', () => {
      renderLayout();
      fireEvent.click(within(openFromTopBar()).getByRole('button', { name: 'Open the full chat page' }));
      expect(screen.getByText('Full chat page')).toBeInTheDocument();
      expect(screen.queryByTestId('ask-ai-drawer')).not.toBeInTheDocument();
    });
  });
});
