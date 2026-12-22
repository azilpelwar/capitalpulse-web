import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { keyboardInset, useKeyboardInset } from '@/features/chat/useKeyboardInset';

describe('keyboardInset', () => {
  it('is the part of the page the keyboard covers', () => {
    expect(keyboardInset(800, 500)).toBe(300);
    expect(keyboardInset(800, 500, 20)).toBe(280);
  });

  it('ignores the address bar sliding and never goes negative', () => {
    expect(keyboardInset(800, 740)).toBe(0);
    expect(keyboardInset(800, 800)).toBe(0);
    expect(keyboardInset(800, 900)).toBe(0);
  });
});

describe('useKeyboardInset', () => {
  const original = window.visualViewport;
  afterEach(() => {
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: original });
  });

  function fakeViewport(height: number) {
    const target = new EventTarget() as EventTarget & { height: number; offsetTop: number; scale: number };
    target.height = height;
    target.offsetTop = 0;
    target.scale = 1;
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: target });
    return target;
  }

  it('is 0 where the browser has no visual viewport', () => {
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined });
    expect(renderHook(() => useKeyboardInset()).result.current).toBe(0);
  });

  it('follows the keyboard opening and closing, and ignores pinch zoom', () => {
    const viewport = fakeViewport(window.innerHeight);
    const { result } = renderHook(() => useKeyboardInset());
    expect(result.current).toBe(0);

    act(() => {
      viewport.height = window.innerHeight - 320;
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe(320);

    act(() => {
      viewport.scale = 2;
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe(0);

    act(() => {
      viewport.scale = 1;
      viewport.height = window.innerHeight;
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe(0);
  });
});
