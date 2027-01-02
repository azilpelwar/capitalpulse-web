import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ComingUp } from '@/features/spending/ComingUp';
import { testVisuals } from '@/features/spending/periodTestFixtures';
import type { UpcomingCharge } from '@/features/spending/periodContract';

const charge = (index: number, overrides: Partial<UpcomingCharge> = {}): UpcomingCharge => ({
  seriesId: `rec_${index}`,
  merchant: `Example Service ${index}`,
  category: 'subscriptions',
  cadence: 'monthly',
  expectedDate: `2026-12-${String(15 + index).padStart(2, '0')}`,
  daysUntil: index + 1,
  amount: 10,
  currency: 'CAD',
  plannedCancel: false,
  ...overrides,
});

describe('ComingUp', () => {
  it('shows the next three, keeps the rest behind "+N more", and adds up the page currency only', () => {
    const onSeeRecurring = vi.fn();
    render(
      <ComingUp
        visuals={testVisuals}
        upcoming={[charge(0), charge(1), charge(2), charge(3), charge(4, { currency: 'USD', amount: 99 })]}
        currency="CAD"
        onSeeRecurring={onSeeRecurring}
      />,
    );
    const card = screen.getByTestId('coming-up');
    expect(card).toHaveTextContent('next 14 days · $40');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: '+2 more' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'See all recurring' }));
    expect(onSeeRecurring).toHaveBeenCalled();
  });

  it('says when nothing is expected', () => {
    render(<ComingUp visuals={testVisuals} upcoming={[]} currency="CAD" onSeeRecurring={() => undefined} />);
    expect(screen.getByTestId('coming-up')).toHaveTextContent('No recurring charge is expected.');
    expect(screen.queryByRole('button', { name: /more/ })).not.toBeInTheDocument();
  });
});
