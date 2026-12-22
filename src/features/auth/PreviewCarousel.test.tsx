import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { PreviewCarousel, type CarouselSlide } from '@/features/auth/PreviewCarousel';

const SLIDES: CarouselSlide[] = ['One', 'Two', 'Three'].map((name) => ({
  id: name.toLowerCase(),
  title: `Title ${name}`,
  body: `Body ${name}`,
  render: () => <button type="button">{`Inside ${name}`}</button>,
}));

function mockReducedMotion(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? matches : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function renderCarousel() {
  return render(<PreviewCarousel slides={SLIDES} label="Product previews" intervalMs={1000} />);
}

const carousel = () => screen.getByRole('region', { name: 'Product previews' });
const shown = () => carousel().querySelector('[data-slide]')?.getAttribute('data-slide');
const tick = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('PreviewCarousel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockReducedMotion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows one slide with its caption and advances by itself, wrapping at the end', () => {
    renderCarousel();
    expect(shown()).toBe('one');
    expect(screen.getByText('Title One')).toBeTruthy();
    expect(screen.getByText('Body One')).toBeTruthy();
    expect(screen.queryByText('Inside Two')).toBeNull();
    tick(1000);
    expect(shown()).toBe('two');
    tick(2000);
    expect(shown()).toBe('one');
  });

  it('pauses while hovered and resumes after', () => {
    renderCarousel();
    fireEvent.mouseEnter(carousel());
    tick(5000);
    expect(shown()).toBe('one');
    fireEvent.mouseLeave(carousel());
    tick(1000);
    expect(shown()).toBe('two');
  });

  it('pauses while something inside has focus', () => {
    renderCarousel();
    act(() => screen.getByRole('button', { name: 'Inside One' }).focus());
    tick(5000);
    expect(shown()).toBe('one');
    act(() => (document.activeElement as HTMLElement).blur());
    tick(1000);
    expect(shown()).toBe('two');
  });

  it('never advances by itself when reduced motion is asked for, but the controls still work', () => {
    mockReducedMotion(true);
    renderCarousel();
    tick(10000);
    expect(shown()).toBe('one');
    expect(screen.queryByRole('button', { name: /automatic rotation/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next preview' }));
    expect(shown()).toBe('two');
  });

  it('has a pause button that stops and restarts the rotation', () => {
    renderCarousel();
    const pause = screen.getByRole('button', { name: 'Pause automatic rotation' });
    fireEvent.click(pause);
    tick(5000);
    expect(shown()).toBe('one');
    fireEvent.click(screen.getByRole('button', { name: 'Play automatic rotation' }));
    tick(1000);
    expect(shown()).toBe('two');
  });

  it('moves with previous, next and the dots', () => {
    renderCarousel();
    fireEvent.click(screen.getByRole('button', { name: 'Previous preview' }));
    expect(shown()).toBe('three');
    fireEvent.click(screen.getByRole('button', { name: 'Next preview' }));
    expect(shown()).toBe('one');
    const dot = screen.getByRole('button', { name: 'Show preview 2 of 3: Title Two' });
    fireEvent.click(dot);
    expect(shown()).toBe('two');
    expect(dot.getAttribute('aria-current')).toBe('true');
    expect(screen.getByRole('group', { name: '2 of 3: Title Two' })).toBeTruthy();
  });

  it('moves with the arrow keys', () => {
    renderCarousel();
    const next = screen.getByRole('button', { name: 'Next preview' });
    fireEvent.keyDown(next, { key: 'ArrowRight' });
    expect(shown()).toBe('two');
    fireEvent.keyDown(next, { key: 'ArrowLeft' });
    expect(shown()).toBe('one');
  });

  it('moves on a sideways swipe and ignores a vertical scroll', () => {
    renderCarousel();
    const slide = () => screen.getByRole('group', { name: /of 3/ });
    fireEvent.touchStart(slide(), { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(slide(), { changedTouches: [{ clientX: 120, clientY: 110 }] });
    expect(shown()).toBe('two');
    fireEvent.touchStart(slide(), { touches: [{ clientX: 120, clientY: 100 }] });
    fireEvent.touchEnd(slide(), { changedTouches: [{ clientX: 200, clientY: 105 }] });
    expect(shown()).toBe('one');
    fireEvent.touchStart(slide(), { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(slide(), { changedTouches: [{ clientX: 150, clientY: 300 }] });
    expect(shown()).toBe('one');
  });

  it('announces the caption politely only when it is not rotating by itself', () => {
    renderCarousel();
    const caption = () => screen.getByText('Title One').parentElement;
    expect(caption()?.getAttribute('aria-live')).toBe('off');
    fireEvent.mouseEnter(carousel());
    expect(caption()?.getAttribute('aria-live')).toBe('polite');
    expect(caption()?.getAttribute('aria-atomic')).toBe('true');
  });
});
