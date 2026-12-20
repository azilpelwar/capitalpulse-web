import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { GetStarted } from '@/components/onboarding/GetStarted';

function Where() {
  const location = useLocation();
  return <div data-testid="where">{location.pathname + location.search}</div>;
}

function renderAt() {
  return render(
    <MemoryRouter initialEntries={['/overview']}>
      <Routes>
        <Route path="/overview" element={<GetStarted />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('GetStarted', () => {
  it('explains the product and lists the three ways to add data', () => {
    renderAt();
    expect(screen.getByRole('heading', { name: 'Welcome to CapitalPulse' })).toBeInTheDocument();
    expect(screen.getByText('Add holdings yourself')).toBeInTheDocument();
    expect(screen.getByText('Connect an investment account')).toBeInTheDocument();
    expect(screen.getByText('Track spending')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'AI Chat' })).toHaveAttribute('href', '/chat');
  });

  it('opens the add-holding form via ?add=1', async () => {
    renderAt();
    await userEvent.click(screen.getByRole('button', { name: 'Add a holding' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/portfolio?add=1');
  });

  it.each(['Connect investments', 'Connect a bank or card'])(
    '%s opens Connections with the add dialog open',
    async (name) => {
      renderAt();
      await userEvent.click(screen.getByRole('button', { name }));
      expect(screen.getByTestId('where')).toHaveTextContent('/connections?add=1');
    },
  );
});
