import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Logo } from '@/design/Logo';
import { logoInitial, safeLogoUrl } from '@/design/logoUtils';

describe('Logo', () => {
  it('shows the image when the URL is https', () => {
    const { container } = render(<Logo src="https://logos.example.com/a.png" name="Northwind Bank" />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://logos.example.com/a.png');
    expect(screen.queryByText('N')).toBeNull();
  });

  it('falls back to the initial when the URL is missing', () => {
    const { container } = render(<Logo name="northwind bank" />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('N')).toBeInTheDocument();
  });

  it('falls back to the initial when the image fails to load', () => {
    const { container } = render(<Logo src="https://logos.example.com/broken.png" name="Acme Fund" />);
    fireEvent.error(container.querySelector('img') as HTMLImageElement);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('tries again when the URL changes after a failure', () => {
    const { container, rerender } = render(<Logo src="https://logos.example.com/broken.png" name="Acme" />);
    fireEvent.error(container.querySelector('img') as HTMLImageElement);
    rerender(<Logo src="https://logos.example.com/good.png" name="Acme" />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://logos.example.com/good.png');
  });

  it('renders an inline image (data URI), and no other data URI', () => {
    const inline = 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E';
    expect(safeLogoUrl(inline)).toBe(inline);
    expect(safeLogoUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    expect(safeLogoUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    const { container } = render(<Logo src={inline} name="Acme" />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe(inline);
  });

  it('never renders a non-https URL', () => {
    const { container } = render(<Logo src="javascript:alert(1)" name="Acme" />);
    expect(container.querySelector('img')).toBeNull();
    expect(safeLogoUrl('http://logos.example.com/a.png')).toBeNull();
  });

  it('supports sizes and the outlined variant', () => {
    const { container, rerender } = render(<Logo name="Acme" size="sm" />);
    const tile = () => container.firstElementChild as HTMLElement;
    expect(tile().style.width).toBe('24px');
    expect(tile()).toHaveClass('bg-cp-canvas');
    rerender(<Logo name="Acme" size="lg" outlined />);
    expect(tile().style.width).toBe('36px');
    expect(tile()).toHaveClass('bg-cp-card');
  });

  it('derives a safe initial from any name', () => {
    expect(logoInitial('  (the) acme')).toBe('T');
    expect(logoInitial('360 Fund')).toBe('3');
    expect(logoInitial('')).toBe('?');
    expect(logoInitial(undefined)).toBe('?');
  });
});
