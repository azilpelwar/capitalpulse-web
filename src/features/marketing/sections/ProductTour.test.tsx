import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProductTour } from '@/features/marketing/sections/ProductTour';

describe('ProductTour', () => {
  beforeEach(() => {
    // jsdom has no media playback.
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      value: vi.fn(() => Promise.resolve()),
    });
  });

  it('autoplays the silent loop by default', () => {
    render(<ProductTour />);
    const video = screen.getByTestId('product-tour-video') as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/media/capitalpulse-loop.mp4');
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.autoplay).toBe(true);
    expect(video.controls).toBe(false);
    expect(video.querySelector('track')).toBeNull();
  });

  it('switches to the narrated tour with controls and captions', async () => {
    render(<ProductTour />);
    await userEvent.click(screen.getByRole('button', { name: /watch the full tour/i }));
    const video = screen.getByTestId('product-tour-video') as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/media/capitalpulse-tour.mp4');
    expect(video.controls).toBe(true);
    expect(video.loop).toBe(false);
    expect(video.muted).toBe(false);
    const track = video.querySelector('track');
    expect(track?.getAttribute('src')).toBe('/media/capitalpulse-tour.en.vtt');
    expect(track?.getAttribute('kind')).toBe('captions');
    expect(track?.hasAttribute('default')).toBe(false);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /watch the full tour/i })).not.toBeInTheDocument();
  });

  it('clicking the silent loop opens the narrated tour', async () => {
    render(<ProductTour />);
    await userEvent.click(screen.getByRole('button', { name: /play the tour with sound/i }));
    const video = screen.getByTestId('product-tour-video') as HTMLVideoElement;
    expect(video.getAttribute('src')).toBe('/media/capitalpulse-tour.mp4');
    expect(video.controls).toBe(true);
    expect(video.muted).toBe(false);
    expect(screen.queryByTestId('product-tour-overlay')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /watch the full tour/i })).not.toBeInTheDocument();
  });
});
