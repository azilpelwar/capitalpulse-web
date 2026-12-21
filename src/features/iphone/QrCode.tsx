import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** QR code as an inline SVG image (no canvas, works in tests). */
export function QrCode({ value, label, size = 168 }: { value: string; label: string; size?: number }) {
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    QRCode.toString(value, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
      .then((s) => {
        if (alive) setSvg(s);
      })
      .catch(() => {
        if (alive) setSvg(null);
      });
    return () => {
      alive = false;
    };
  }, [value]);

  if (!svg) return <div style={{ width: size, height: size }} className="rounded-cp bg-cp-canvas" aria-hidden="true" />;
  return (
    <img
      src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`}
      alt={label}
      width={size}
      height={size}
      // QR codes need dark-on-light to scan, in either theme.
      className="rounded-cp bg-white p-1"
    />
  );
}
