/** SVG path for one donut slice between two angles (radians). */
export function donutSegment(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  start: number,
  end: number,
): string {
  // An SVG arc whose start and end points match draws nothing, so a single
  // 100% slice would leave the ring empty. Draw a full ring as two halves.
  if (end - start >= Math.PI * 2 - 1e-9) {
    const mid = start + Math.PI;
    return `${donutSegment(cx, cy, outer, inner, start, mid)} ${donutSegment(cx, cy, outer, inner, mid, start + Math.PI * 2)}`;
  }
  const large = end - start > Math.PI ? 1 : 0;
  const ox1 = cx + Math.cos(start) * outer;
  const oy1 = cy + Math.sin(start) * outer;
  const ox2 = cx + Math.cos(end) * outer;
  const oy2 = cy + Math.sin(end) * outer;
  const ix1 = cx + Math.cos(end) * inner;
  const iy1 = cy + Math.sin(end) * inner;
  const ix2 = cx + Math.cos(start) * inner;
  const iy2 = cy + Math.sin(start) * inner;
  return [
    `M ${ox1} ${oy1}`,
    `A ${outer} ${outer} 0 ${large} 1 ${ox2} ${oy2}`,
    `L ${ix1} ${iy1}`,
    `A ${inner} ${inner} 0 ${large} 0 ${ix2} ${iy2}`,
    'Z',
  ].join(' ');
}
