import { Link } from 'react-router-dom';
import { usePalette } from '@/contexts/useTheme';
import { BrandMark } from '@/design/BrandMark';
import {
  PRIVACY_CONTACT_EMAIL,
  PRIVACY_LAST_UPDATED,
  privacyIntro,
  privacySections,
} from '@/features/marketing/privacyContent';

/** Public privacy policy (/privacy). No sign-in, no API calls. */
const PrivacyPage = () => {
  const p = usePalette();

  return (
    <div style={{ minHeight: '100vh', background: p.canvas, color: p.textPrimary }}>
      <header
        style={{
          maxWidth: 760,
          margin: '0 auto',
          padding: '24px 32px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Link
          to="/"
          aria-label="CapitalPulse home"
          style={{ display: 'flex', alignItems: 'center', gap: 8, textDecoration: 'none', color: p.textPrimary }}
        >
          <BrandMark accent={p.accent} size={26} iconSize={14} radius={7} />
          <span style={{ fontSize: 15, fontWeight: 500 }}>CapitalPulse</span>
        </Link>
        <Link to="/" style={{ fontSize: 14, color: p.textSecondary, textDecoration: 'none' }}>
          Back to home
        </Link>
      </header>

      <main style={{ maxWidth: 760, margin: '0 auto', padding: '24px 32px 96px' }}>
        <h1 style={{ fontSize: 34, fontWeight: 500, letterSpacing: '-0.02em', marginBottom: 8 }}>
          Privacy Policy
        </h1>
        <p style={{ fontSize: 14, color: p.textSecondary, marginBottom: 28 }}>
          Last updated: {PRIVACY_LAST_UPDATED}
        </p>
        <p style={{ fontSize: 16, lineHeight: 1.7, color: p.textSecondary, marginBottom: 40 }}>
          {privacyIntro}
        </p>

        {privacySections.map((section) => (
          <section key={section.id} id={section.id} style={{ marginBottom: 36 }}>
            <h2 style={{ fontSize: 20, fontWeight: 500, letterSpacing: '-0.01em', marginBottom: 12 }}>
              {section.title}
            </h2>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                fontSize: 15,
                lineHeight: 1.7,
                color: p.textSecondary,
              }}
            >
              {section.paragraphs?.map((text) => <p key={text}>{text}</p>)}
              {section.bullets && (
                <ul style={{ margin: 0, paddingLeft: 20, listStyle: 'disc', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {section.bullets.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              )}
              {section.links?.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: p.accent }}
                >
                  {link.label}
                </a>
              ))}
            </div>
          </section>
        ))}

        <section id="contact" style={{ marginBottom: 36 }}>
          <h2 style={{ fontSize: 20, fontWeight: 500, letterSpacing: '-0.01em', marginBottom: 12 }}>
            Contact
          </h2>
          <p style={{ fontSize: 15, lineHeight: 1.7, color: p.textSecondary }}>
            Questions, or a request to access, correct or delete your data? Email{' '}
            <a href={`mailto:${PRIVACY_CONTACT_EMAIL}`} style={{ color: p.accent }}>
              {PRIVACY_CONTACT_EMAIL}
            </a>
            .
          </p>
        </section>
      </main>
    </div>
  );
};

export default PrivacyPage;
