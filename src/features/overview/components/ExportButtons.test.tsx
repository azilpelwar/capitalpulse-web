import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ExportButtons from '@/features/overview/components/ExportButtons';
import type { AnalyticsBundle } from '@/types/analytics';

vi.mock('@/contexts/useCurrency', () => ({
  useCurrency: () => ({ displayCurrency: 'USD', defaultCurrency: 'USD', convertAmount: (amount: number) => amount, ratesAsOf: null }),
}));
vi.mock('@/services/portfolio', () => ({
  portfolioService: { getPortfolio: vi.fn().mockResolvedValue({ success: true, data: [] }) },
}));

const data: AnalyticsBundle = { summary: {}, allocation: {}, performance: {} };

describe('ExportButtons', () => {
  it('is one icon button named Export, with both exports in its menu', () => {
    render(<ExportButtons analyticsData={data} currency="USD" />);
    // No button with words: the header keeps one primary action.
    const button = screen.getByRole('button', { name: 'Export' });
    expect(button).toHaveTextContent('');
    expect(button).toHaveAttribute('title', 'Export');
    fireEvent.click(button);
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Export CSV', 'Export PDF']);
  });

  it('becomes the "More actions" overflow when it carries other actions (the phone header)', () => {
    const refresh = vi.fn();
    render(
      <ExportButtons analyticsData={data} currency="USD" extraItems={[{ id: 'refresh', label: 'Refresh', onSelect: refresh }]} />,
    );
    expect(screen.queryByRole('button', { name: 'Export' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Export CSV', 'Export PDF', 'Refresh']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Refresh' }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('says why an export failed instead of failing silently', async () => {
    render(<ExportButtons analyticsData={data} currency="USD" />);
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Export CSV' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No holdings to export');
  });

  it('renders nothing without analytics data', () => {
    const { container } = render(<ExportButtons analyticsData={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
