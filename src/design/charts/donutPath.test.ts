import { describe, expect, it } from 'vitest';
import { donutSegment } from './donutPath';

describe('donutSegment', () => {
  it('draws a full ring for a single 100% slice', () => {
    const start = -Math.PI / 2;
    const path = donutSegment(80, 80, 79, 62, start, start + Math.PI * 2);
    // Two closed half-ring segments, each with two arcs.
    expect(path.match(/Z/g)).toHaveLength(2);
    expect(path.match(/A /g)).toHaveLength(4);
  });

  it('keeps one segment for a partial slice', () => {
    const path = donutSegment(80, 80, 79, 62, 0, Math.PI / 2);
    expect(path.match(/Z/g)).toHaveLength(1);
  });
});
