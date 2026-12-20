import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { HideAmountsToggle } from '@/design/HideAmountsToggle';
import { useHideAmountsShortcut } from '@/hooks/useHideAmountsShortcut';
import { isAmountsHidden, setAmountsHidden } from '@/design/amountVisibility';
import { formatCurrency } from '@/utils/formatters';
import { useAmountsHidden } from '@/contexts/useAmountsHidden';

function Balance() {
  useAmountsHidden();
  useHideAmountsShortcut();
  return (
    <div>
      <span data-testid="balance">{formatCurrency(73026.64, 'USD')}</span>
      <HideAmountsToggle />
      <input aria-label="search" />
    </div>
  );
}

afterEach(() => {
  setAmountsHidden(false);
});

describe('HideAmountsToggle', () => {
  it('hides and shows amounts on click, with a "Toggle privacy" tooltip', () => {
    render(<Balance />);
    expect(screen.getByTestId('balance')).toHaveTextContent('$73,026.64');
    expect(screen.getByRole('tooltip')).toHaveTextContent('Toggle privacy');

    fireEvent.click(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(screen.getByTestId('balance')).toHaveTextContent('$••••');
    expect(screen.getByRole('button', { name: 'Show amounts' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Show amounts' }));
    expect(screen.getByTestId('balance')).toHaveTextContent('$73,026.64');
  });

  it('toggles with the I key, but not while typing in a field', () => {
    render(<Balance />);
    fireEvent.keyDown(window, { key: 'i' });
    expect(isAmountsHidden()).toBe(true);
    expect(screen.getByTestId('balance')).toHaveTextContent('$••••');

    fireEvent.keyDown(screen.getByLabelText('search'), { key: 'i' });
    expect(isAmountsHidden()).toBe(true);

    fireEvent.keyDown(window, { key: 'I', metaKey: true });
    expect(isAmountsHidden()).toBe(true);
  });
});
