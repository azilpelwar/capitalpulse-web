import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Sparkline } from '@/design/charts/Sparkline';
import { sparklineChange, sparklineLabel, sparklinePoints } from '@/design/charts/sparklineMath';

describe('sparkline arithmetic', () => {
  it('reads the change from the first to the last value', () => {
    expect(sparklineChange([100, 90, 104.2])).toEqual({ percent: expect.closeTo(4.2, 5), direction: 'up' });
    expect(sparklineChange([50, 60, 49.5]).direction).toBe('down');
    // A move that prints as 0.0% is level, not green or red.
    expect(sparklineChange([100, 120, 100.04]).direction).toBe('flat');
    expect(sparklineChange([7])).toEqual({ percent: null, direction: 'flat' });
    expect(sparklineChange([])).toEqual({ percent: null, direction: 'flat' });
    // No percentage from a first value of zero, but the direction is still known.
    expect(sparklineChange([0, 5])).toEqual({ percent: null, direction: 'up' });
  });

  it('says the change in words', () => {
    expect(sparklineLabel([100, 104.2], '30 days')).toBe('up 4.2% in 30 days');
    expect(sparklineLabel([100, 99], '30 days')).toBe('down 1.0% in 30 days');
    expect(sparklineLabel([100, 100], '30 days')).toBe('level over 30 days');
    expect(sparklineLabel([0, 3], '30 days')).toBe('up over 30 days');
  });

  it('lays the points out inside the box, oldest on the left and the highest at the top', () => {
    expect(sparklinePoints([1, 3, 2], 80, 24, 2)).toBe('2,22 40,2 78,12');
    // A level series is a straight line through the middle; values that are not numbers are skipped.
    expect(sparklinePoints([5, Number.NaN, 5], 80, 24, 2)).toBe('2,12 78,12');
    expect(sparklinePoints([], 80, 24)).toBe('');
  });
});

describe('Sparkline', () => {
  it('draws one line with an accessible name, coloured by direction', () => {
    const { container, rerender } = render(<Sparkline values={[10, 11, 12]} period="30 days" />);
    const up = screen.getByRole('img', { name: 'up 20.0% in 30 days' });
    expect(up).toHaveAttribute('data-sparkline', 'up');
    expect(container.querySelectorAll('polyline')).toHaveLength(1);
    expect(container.querySelector('polyline')).toHaveAttribute('stroke', 'var(--cp-gain)');
    // No axis, no grid: the line is the only mark.
    expect(container.querySelectorAll('line, rect, text, path')).toHaveLength(0);

    rerender(<Sparkline values={[12, 11, 9]} period="30 days" />);
    expect(screen.getByRole('img', { name: 'down 25.0% in 30 days' })).toHaveAttribute('data-sparkline', 'down');
    expect(container.querySelector('polyline')).toHaveAttribute('stroke', 'var(--cp-loss)');
  });

  it('draws nothing from fewer than two values', () => {
    const { container } = render(<Sparkline values={[42]} period="30 days" />);
    expect(container).toBeEmptyDOMElement();
  });
});
