import { type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { getPalette, withAlpha } from '@/design/tokens';
import { useSystemTheme } from '@/hooks/useSystemTheme';
import { BrandMark } from '@/design/BrandMark';
import { IconWell } from '@/design/IconWell';
import { AppIcon, type AppIconName } from '@/design/Icons';

interface Highlight {
  text: string;
  icon: AppIconName;
}

const AUTH_HIGHLIGHTS: Highlight[] = [
  { text: 'Multi-currency net worth', icon: 'globe' },
  { text: 'Read-only account sync', icon: 'lock' },
  { text: 'AI on your real holdings', icon: 'spark' },
  { text: 'Family wealth view', icon: 'group' },
];

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  /** Optional content below the highlights card (e.g. Terms). */
  footer?: ReactNode;
  /** Signup highlights card had marginBottom: 20; Login did not. */
  highlightsMarginBottom?: number;
}

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  highlightsMarginBottom,
}: AuthLayoutProps) {
  const [theme] = useSystemTheme();
  const p = getPalette(theme);

  const pageStyle: CSSProperties = {
    minHeight: '100vh',
    background: p.canvas,
    color: p.textPrimary,
    colorScheme: theme,
    fontFamily: "'Inter', system-ui, sans-serif",
    WebkitFontSmoothing: 'antialiased',
    transition: 'background 0.3s ease, color 0.3s ease',
    display: 'flex',
    flexDirection: 'column',
  };

  return (
    <div style={pageStyle}>
      <header
        style={{
          maxWidth: 1180,
          width: '100%',
          margin: '0 auto',
          padding: '24px 32px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          boxSizing: 'border-box',
        }}
      >
        <Link
          to="/"
          style={{
            padding: '9px 14px',
            borderRadius: 10,
            border: `1px solid ${p.border}`,
            background: 'transparent',
            color: p.textPrimary,
            fontSize: 14,
            fontWeight: 500,
            textDecoration: 'none',
            fontFamily: 'inherit',
          }}
        >
          ← Home
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <BrandMark accent={p.accent} size={28} />
          <span style={{ fontSize: 16, fontWeight: 500, letterSpacing: '-0.01em' }}>
            CapitalPulse
          </span>
        </div>
      </header>

      <main
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px 32px 64px',
        }}
      >
        <div style={{ width: '100%', maxWidth: 420 }}>
          <div style={{ textAlign: 'center', marginBottom: 32 }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
              <BrandMark accent={p.accent} size={40} iconSize={22} radius={10} />
            </div>
            <h1
              style={{
                fontSize: 28,
                fontWeight: 500,
                letterSpacing: '-0.01em',
                marginBottom: 8,
              }}
            >
              {title}
            </h1>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: p.textSecondary }}>{subtitle}</p>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 24 }}>
            {children}
          </div>

          <div
            style={{
              background: p.card,
              border: `1px solid ${p.border}`,
              borderRadius: 12,
              padding: 20,
              ...(highlightsMarginBottom != null ? { marginBottom: highlightsMarginBottom } : {}),
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                position: 'absolute',
                top: -40,
                right: -40,
                width: 120,
                height: 120,
                borderRadius: '50%',
                background: withAlpha(p.accent, 0.06),
                pointerEvents: 'none',
              }}
            />
            <p
              style={{
                fontSize: 13,
                color: p.textSecondary,
                textAlign: 'center',
                marginBottom: 14,
                position: 'relative',
              }}
            >
              What you get inside
            </p>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 14,
                position: 'relative',
              }}
            >
              {AUTH_HIGHLIGHTS.map((item) => (
                <div
                  key={item.text}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    fontSize: 13,
                    lineHeight: 1.4,
                    color: p.textSecondary,
                  }}
                >
                  <IconWell palette={p} tone="accent" size={28} radius={7}>
                    <AppIcon name={item.icon} color={p.accent} size={14} />
                  </IconWell>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          </div>

          {footer}
        </div>
      </main>
    </div>
  );
}
