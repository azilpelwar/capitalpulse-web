import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SecurityAvatar from './SecurityAvatar';

describe('SecurityAvatar', () => {
  it('shows the logo when there is one', () => {
    const { container } = render(<SecurityAvatar symbol="AAPL" logoUrl="https://logos.example.com/logos/1-abc.png" />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('https://logos.example.com/logos/1-abc.png');
    expect(screen.queryByText('A')).toBeNull();
  });

  it('falls back to the letter when the logo fails to load', () => {
    const { container } = render(<SecurityAvatar symbol="tsla" logoUrl="https://logos.example.com/logos/2-def.png" />);
    fireEvent.error(container.querySelector('img') as HTMLImageElement);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('T')).toBeTruthy();
  });

  it('shows the letter without a logo, and ignores non-https urls', () => {
    const { container, rerender } = render(<SecurityAvatar symbol="VTI" logoUrl={null} />);
    expect(screen.getByText('V')).toBeTruthy();
    rerender(<SecurityAvatar symbol="VTI" logoUrl="javascript:alert(1)" />);
    expect(container.querySelector('img')).toBeNull();
    rerender(<SecurityAvatar symbol={undefined} />);
    expect(screen.getByText('?')).toBeTruthy();
  });
});
