import { describe, expect, it } from 'vitest';
import { squarify } from '@/design/charts/treemapLayout';

const value = (n: number) => n;
const area = (r: { width: number; height: number }) => r.width * r.height;

describe('squarify', () => {
  it('gives each tile an area proportional to its value and fills the box', () => {
    const rects = squarify([6, 6, 4, 3, 2, 2, 1], 600, 400, value);
    expect(rects).toHaveLength(7);
    const total = rects.reduce((sum, rect) => sum + area(rect), 0);
    expect(total).toBeCloseTo(600 * 400, 5);
    for (const rect of rects) {
      expect(area(rect)).toBeCloseTo((rect.item / 24) * 600 * 400, 5);
    }
  });

  it('keeps every tile inside the box without overlap', () => {
    const rects = squarify([50, 30, 20, 10, 8, 5, 3, 2, 1, 1], 390, 280, value);
    for (const rect of rects) {
      expect(rect.x).toBeGreaterThanOrEqual(-1e-6);
      expect(rect.y).toBeGreaterThanOrEqual(-1e-6);
      expect(rect.x + rect.width).toBeLessThanOrEqual(390 + 1e-6);
      expect(rect.y + rect.height).toBeLessThanOrEqual(280 + 1e-6);
    }
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i]!;
        const b = rects[j]!;
        const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
        expect(overlapX > 1e-6 && overlapY > 1e-6).toBe(false);
      }
    }
  });

  it('places the largest tile first, at the origin', () => {
    const rects = squarify([1, 9, 3], 300, 200, value);
    expect(rects[0]?.item).toBe(9);
    expect(rects[0]?.x).toBe(0);
    expect(rects[0]?.y).toBe(0);
  });

  it('keeps tiles reasonably square for similar values', () => {
    const rects = squarify([1, 1, 1, 1], 400, 400, value);
    for (const rect of rects) {
      const ratio = Math.max(rect.width / rect.height, rect.height / rect.width);
      expect(ratio).toBeLessThanOrEqual(1.01);
    }
  });

  it('skips zero, negative and non-numeric values', () => {
    const rects = squarify([5, 0, -3, Number.NaN, 5], 200, 100, value);
    expect(rects.map((rect) => rect.item)).toEqual([5, 5]);
  });

  it('returns nothing for an empty list or an empty box', () => {
    expect(squarify([], 100, 100, value)).toEqual([]);
    expect(squarify([1, 2], 0, 100, value)).toEqual([]);
    expect(squarify([0, 0], 100, 100, value)).toEqual([]);
  });

  it('gives a single item the whole box', () => {
    expect(squarify([42], 320, 180, value)).toEqual([{ item: 42, x: 0, y: 0, width: 320, height: 180 }]);
  });
});
