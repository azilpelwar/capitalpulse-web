import type { LandingChromeProps } from '@/features/marketing/sections/types';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/design/BrandMark';

export function Footer({
  p,
}: LandingChromeProps) {
  return (
      <footer
        style={{
          maxWidth: 1180,
          margin: '0 auto',
          padding: '28px 32px',
          borderTop: `1px solid ${p.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <BrandMark accent={p.accent} size={22} iconSize={12} radius={6} />
          <span style={{ fontSize: 13, fontWeight: 500, color: p.textSecondary }}>CapitalPulse</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <Link to="/privacy" style={{ fontSize: 13, color: p.textSecondary, textDecoration: 'none' }}>
            Privacy
          </Link>
          <span style={{ fontSize: 13, color: p.textSecondary }}>© 2026 CapitalPulse</span>
        </div>
      </footer>
  );
}
