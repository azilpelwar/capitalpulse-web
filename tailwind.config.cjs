/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Design-system tokens (prefer these going forward)
        cp: {
          canvas: 'var(--cp-canvas)',
          card: 'var(--cp-card)',
          border: 'var(--cp-border)',
          'border-strong': 'var(--cp-border-strong)',
          text: 'var(--cp-text)',
          muted: 'var(--cp-text-muted)',
          accent: 'var(--cp-accent)',
          'accent-soft': 'var(--cp-accent-soft)',
          'accent-soft-strong': 'var(--cp-accent-soft-strong)',
          'accent-border': 'var(--cp-accent-border)',
          gain: 'var(--cp-gain)',
          loss: 'var(--cp-loss)',
          'loss-soft': 'var(--cp-loss-soft)',
          'loss-border': 'var(--cp-loss-border)',
          'logo-tile': 'var(--cp-logo-tile)',
          // Data colours: charts, legends, category / sector markers only.
          'data-1': 'var(--cp-data-1)',
          'data-2': 'var(--cp-data-2)',
          'data-3': 'var(--cp-data-3)',
          'data-4': 'var(--cp-data-4)',
          'data-5': 'var(--cp-data-5)',
          'data-6': 'var(--cp-data-6)',
          'data-7': 'var(--cp-data-7)',
          'data-8': 'var(--cp-data-8)',
          'data-other': 'var(--cp-data-other)',
        },
        // Remapped: primary ≈ accent blue #2563eb
        primary: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#2563eb',
          600: '#1d4ed8',
          700: '#1e40af',
          800: '#1e3a8a',
          900: '#1e3a8a',
        },
        // Remapped: accent ≈ gain green (legacy "success teal")
        accent: {
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#6ee7b7',
          400: '#34d399',
          500: '#059669',
          600: '#047857',
          700: '#065f46',
          800: '#064e3b',
          900: '#022c22',
        },
        neutral: {
          50: '#f7f8fa',
          100: '#f1f3f5',
          200: '#e2e4e9',
          300: '#d1d5db',
          400: '#9a9fa8',
          500: '#6b7280',
          600: '#5c6270',
          700: '#495057',
          800: '#343a40',
          900: '#14161a',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['IBM Plex Mono', 'Courier New', 'monospace'],
      },
      borderRadius: {
        cp: '10px',
        'cp-md': '12px',
        'cp-lg': '16px',
      },
      maxWidth: {
        cp: '1180px',
      },
      boxShadow: {
        'sm': 'none',
        'DEFAULT': 'none',
        'md': 'none',
        'lg': 'none',
        'xl': 'none',
        '2xl': 'none',
      },
      animation: {
        'fade-in': 'fadeIn 400ms ease-out',
        'slide-in': 'slideIn 300ms ease-out',
        'slide-up': 'slideUp 400ms ease-out',
        'scale-in': 'scaleIn 300ms ease-out',
        'shimmer': 'shimmer 2s infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideIn: {
          '0%': { transform: 'translateX(-12px)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(24px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        scaleIn: {
          '0%': { transform: 'scale(0.98)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [
    require('@tailwindcss/forms'),
  ],
}
