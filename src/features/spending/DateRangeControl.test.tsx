import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DateRangeControl } from '@/features/spending/DateRangeControl';
import type { PeriodSelection } from '@/features/spending/periodContract';

const PERIOD = { from: '2026-12-01', to: '2026-12-14', days: 14 };
const PREVIOUS = { from: '2026-11-01', to: '2026-11-14', days: 14, coverage: 'full' as const };

function renderControl(selection: PeriodSelection = { preset: 'this_month' }) {
  const onChange = vi.fn();
  render(<DateRangeControl selection={selection} onChange={onChange} period={PERIOD} previous={PREVIOUS} />);
  return onChange;
}

describe('DateRangeControl', () => {
  it('shows the presets, the range on screen and what it is compared with', () => {
    renderControl();
    expect(screen.getByRole('button', { name: 'This month' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Last 90 days' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('date-range-summary')).toHaveTextContent(
      'Dec 1 – Dec 14, 2026 · compared with Nov 1 – Nov 14, 2026',
    );
  });

  it('switches preset', () => {
    const onChange = renderControl();
    fireEvent.click(screen.getByRole('button', { name: 'Last month' }));
    expect(onChange).toHaveBeenCalledWith({ preset: 'last_month' });
  });

  it('applies a custom range, starting from the range on screen', () => {
    const onChange = renderControl();
    fireEvent.click(screen.getByRole('button', { name: 'Custom' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText('From')).toHaveValue('2026-12-01');
    expect(screen.getByLabelText('To')).toHaveValue('2026-12-14');

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-10-05' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onChange).toHaveBeenCalledWith({ preset: 'custom', from: '2026-10-05', to: '2026-11-20' });
    expect(screen.queryByRole('form', { name: 'Custom date range' })).not.toBeInTheDocument();
  });

  it('refuses a backwards, incomplete or over-long range', () => {
    const onChange = renderControl();
    fireEvent.click(screen.getByRole('button', { name: 'Custom' }));

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-10' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('alert')).toHaveTextContent('The start date is after the end date.');

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Pick both dates.');

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2023-01-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('alert')).toHaveTextContent('two years or less');
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('form', { name: 'Custom date range' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'This month' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('leaves the comparison out when there is no earlier history', () => {
    render(
      <DateRangeControl
        selection={{ preset: 'this_month' }}
        onChange={vi.fn()}
        period={PERIOD}
        previous={{ ...PREVIOUS, coverage: 'none' }}
      />,
    );
    expect(screen.getByTestId('date-range-summary')).not.toHaveTextContent('compared with');
  });
});
