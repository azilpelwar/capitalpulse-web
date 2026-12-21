import { useNavigate } from 'react-router-dom';
import type { LandingChromeProps } from '@/features/marketing/sections/types';
import { useAuth } from '@/contexts/useAuth';
import { BrandMark } from '@/design/BrandMark';
import { ThemeToggle } from '@/design/ThemeToggle';
import { withAlpha } from '@/design/tokens';
import {
  heroCurrencies,
} from '@/features/marketing/landingContent';

export function Hero({
  p,
  mounted,
  handleJoinWaitlist,
  btnPrimary,
  btnSecondary,
}: LandingChromeProps) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const signInLabel = isAuthenticated ? 'Open dashboard' : 'Sign in';
  const handleSignIn = () => navigate(isAuthenticated ? '/overview' : '/login');

  return (
<>
      <header
        style={{
          maxWidth: 1180,
          margin: '0 auto',
          padding: '24px 32px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 24,
          flexWrap: 'wrap',
        }}
      >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BrandMark accent={p.accent} />
            <span style={{ fontSize: 19, fontWeight: 500, letterSpacing: '-0.01em' }}>CapitalPulse</span>
          </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <ThemeToggle showLabel />
          <button
            type="button"
            onClick={handleSignIn}
            style={{
              padding: '9px 4px',
              border: 'none',
              background: 'transparent',
              color: p.textPrimary,
              fontSize: 14,
              fontWeight: 500,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            {signInLabel}
          </button>
          <button
            type="button"
            onClick={handleJoinWaitlist}
            style={{
              padding: '9px 18px',
              borderRadius: 10,
              border: `1px solid ${p.border}`,
              background: 'transparent',
              color: p.textPrimary,
              fontSize: 14,
              fontWeight: 500,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            Join waitlist
          </button>
        </div>
      </header>

      <section
        style={{
          maxWidth: 1180,
          margin: '0 auto',
          padding: '56px 32px 80px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 56,
          alignItems: 'center',
        }}
      >
        <div style={{ flex: '1 1 440px', minWidth: 280 }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 500,
              color: p.textSecondary,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              marginBottom: 18,
            }}
          >
            Multi-currency family wealth
          </div>
          <h1
            style={{
              fontSize: 'clamp(32px, 5vw, 46px)',
              fontWeight: 500,
              lineHeight: 1.15,
              letterSpacing: '-0.02em',
              marginBottom: 20,
              textWrap: 'pretty',
            }}
          >
            Your family's wealth, in every currency, as one number you can trust.
          </h1>
          <p
            style={{
              fontSize: 17,
              lineHeight: 1.6,
              color: p.textSecondary,
              maxWidth: 480,
              marginBottom: 32,
            }}
          >
            CapitalPulse connects your real brokerage accounts and gives you one consolidated net worth
            in your own currency — plus an AI you can ask anything about your portfolio.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
            <button type="button" onClick={handleJoinWaitlist} style={btnPrimary}>
              Join the waitlist
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('product-tour')?.scrollIntoView({ behavior: 'smooth' })
              }
              style={btnSecondary}
            >
              ▶&nbsp; Watch the tour
            </button>
          </div>
          <p style={{ fontSize: 13, lineHeight: 1.55, color: p.textSecondary, maxWidth: 480 }}>
            USD · CAD · INR · Wealthsimple, Questrade, Zerodha & 15,000+ brokers via Plaid and Kite
          </p>
        </div>

        <div
          style={{
            flex: '1 1 380px',
            minWidth: 280,
            opacity: mounted ? 1 : 0,
            transform: `translateY(${mounted ? 0 : 16}px)`,
            transition: 'opacity 0.7s ease, transform 0.7s ease',
          }}
        >
          <div
            style={{
              background: p.card,
              border: `1px solid ${p.border}`,
              borderRadius: 12,
              padding: 28,
              position: 'relative',
              overflow: 'hidden',
            }}
          >
                <div
                  style={{
                    position: 'absolute',
                    top: -60,
                    right: -60,
                    width: 200,
                    height: 200,
                    borderRadius: '50%',
                    background: withAlpha(p.accent, 0.07),
                  }}
                />
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 22,
              }}
            >
              <div style={{ fontSize: 13, color: p.textSecondary }}>Your accounts, live</div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11,
                  fontWeight: 500,
                  color: p.gain,
                }}
              >
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: p.gain }} />
                SYNCED
              </div>
            </div>
            <div style={{ display: 'flex', gap: 24, alignItems: 'center', marginBottom: 24 }}>
              <svg width="96" height="96" viewBox="0 0 96 96" style={{ flexShrink: 0 }} aria-hidden="true">
                <circle cx="48" cy="48" r="40" fill="none" stroke={p.border} strokeWidth="10" />
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  fill="none"
                  stroke={p.accent}
                  strokeWidth="10"
                  strokeDasharray="108 143"
                  strokeLinecap="round"
                  transform="rotate(-90 48 48)"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  fill="none"
                  stroke={p.gain}
                  strokeWidth="10"
                  strokeDasharray="75 143"
                  strokeDashoffset="-108"
                  strokeLinecap="round"
                  transform="rotate(-90 48 48)"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  fill="none"
                  stroke={p.textSecondary}
                  strokeWidth="10"
                  strokeDasharray="68 143"
                  strokeDashoffset="-183"
                  strokeLinecap="round"
                  transform="rotate(-90 48 48)"
                  opacity="0.5"
                />
                <text x="48" y="45" textAnchor="middle" fontSize="18" fontWeight="500" fill={p.textPrimary}>
                  3
                </text>
                <text x="48" y="61" textAnchor="middle" fontSize="9" fill={p.textSecondary}>
                  currencies
                </text>
              </svg>
              <svg
                width="100%"
                height="52"
                viewBox="0 0 150 52"
                preserveAspectRatio="none"
                style={{ display: 'block' }}
                aria-hidden="true"
              >
                <polyline
                  points="0,40 20,36 40,38 60,26 80,30 100,16 120,20 135,8 150,6"
                  fill="none"
                  stroke={p.gain}
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div style={{ height: 1, background: p.border, marginBottom: 20 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {heroCurrencies.map((cur) => (
                <div
                  key={cur.code}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: 13,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 6,
                        background: p.canvas,
                        border: `1px solid ${p.border}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 9,
                        fontWeight: 500,
                        color: p.textSecondary,
                      }}
                    >
                      {cur.code}
                    </div>
                    <span style={{ color: p.textSecondary }}>{cur.label}</span>
                  </div>
                  <span style={{ fontWeight: 500 }}>{cur.amount}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
</>
  );
}
