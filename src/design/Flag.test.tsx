import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Flag } from '@/design/Flag';

describe('Flag', () => {
  it('shows a dot and the label, neutral by default', () => {
    const { container } = render(<Flag>Renews in 19 days</Flag>);
    expect(screen.getByText('Renews in 19 days')).toBeInTheDocument();
    const dot = container.querySelector('i');
    expect(dot).toHaveClass('bg-cp-muted', 'h-1.5', 'w-1.5', 'rounded-full');
    expect(container.firstElementChild).toHaveClass('rounded-md', 'border');
  });

  it.each([
    ['gain', 'bg-cp-gain'],
    ['loss', 'bg-cp-loss'],
    ['accent', 'bg-cp-accent'],
  ] as const)('colours only the dot for tone %s', (tone, dotClass) => {
    const { container } = render(<Flag tone={tone}>Synced</Flag>);
    expect(container.querySelector('i')).toHaveClass(dotClass);
    expect(container.firstElementChild).toHaveClass('text-cp-muted');
  });

  it('can drop the dot', () => {
    const { container } = render(<Flag dot={false}>Optional</Flag>);
    expect(container.querySelector('i')).toBeNull();
  });
});
