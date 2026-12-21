import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Segmented } from '@/design/Segmented';

const RANGES = [
  { value: '1M', label: '1M' },
  { value: '3M', label: '3M' },
  { value: '1Y', label: '1Y' },
  { value: 'ALL', label: 'All', disabled: true },
] as const;

type Range = (typeof RANGES)[number]['value'];

function Harness({ onChange }: { onChange?: (value: Range) => void }) {
  const [value, setValue] = useState<Range>('3M');
  return (
    <Segmented
      ariaLabel="Range"
      options={RANGES}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

describe('Segmented', () => {
  it('is a labelled radio group with one checked segment', () => {
    render(<Harness />);
    expect(screen.getByRole('radiogroup', { name: 'Range' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '3M' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: '1M' })).toHaveAttribute('aria-checked', 'false');
  });

  it('selects on click', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(screen.getByRole('radio', { name: '1Y' }));
    expect(onChange).toHaveBeenCalledWith('1Y');
    expect(screen.getByRole('radio', { name: '1Y' })).toHaveAttribute('aria-checked', 'true');
  });

  it('keeps a single tab stop on the selected segment', () => {
    render(<Harness />);
    expect(screen.getByRole('radio', { name: '3M' })).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('radio', { name: '1M' })).toHaveAttribute('tabindex', '-1');
  });

  it('moves and selects with the arrow keys, wrapping and skipping disabled segments', () => {
    render(<Harness />);
    const group = screen.getByRole('radiogroup');
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: '1Y' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: '1Y' })).toHaveFocus();
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: '1M' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(group, { key: 'ArrowLeft' });
    expect(screen.getByRole('radio', { name: '1Y' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(group, { key: 'Home' });
    expect(screen.getByRole('radio', { name: '1M' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(group, { key: 'End' });
    expect(screen.getByRole('radio', { name: '1Y' })).toHaveAttribute('aria-checked', 'true');
  });

  it('does not fire onChange for the segment that is already selected', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(screen.getByRole('radio', { name: '3M' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('cannot overflow its container: it scrolls inside and never wraps labels', () => {
    render(<Harness />);
    expect(screen.getByRole('radiogroup')).toHaveClass('max-w-full', 'overflow-x-auto');
    expect(screen.getByRole('radio', { name: '1M' })).toHaveClass('whitespace-nowrap', 'shrink-0');
  });
});
