/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        'brand-blue': '#3E60DA',
        'action-blue': '#2F4EB8',
        'hover-blue': '#233D96',
        'ink': '#2A262C',
        'muted': '#69666D',
        'blue-tint': '#EFF3FD',
        'pale': '#F8FAFE',
        'line': '#E3E8F3',
        'periwinkle': '#A9C3F2',
        'pale-sky': '#D1E7FC',
        'mid-blue': '#5785E0',
        'alert': '#B42318',
        navy: {
          900: '#020617',
          950: '#010413',
        },
        royal: {
          500: '#2563eb',
          600: '#1d4ed8',
          700: '#1e40af',
        },
        slate: {
          50: '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a',
        },
        teal: {
          400: '#2dd4bf',
          500: '#14b8a6',
        }
      },
      borderRadius: {
        'none': '0px',
        'xs': '2px',
        'sm': '4px',
        DEFAULT: '4px',     // 4px: inputs, form fields, chips, tags
        'input': '4px',
        'chip': '4px',
        'tag': '4px',
        'md': '5px',        // 5px: buttons, tabs, nav items, search, segmented items
        'btn': '5px',
        'search': '5px',
        'nav': '5px',
        'lg': '8px',        // 8px: Nav CTA (Create button)
        'cta': '8px',
        'xl': '9px',        // 9px: cards, menus, tables, notes, soft panels
        'card': '9px',
        'menu': '9px',
        'table': '9px',
        '2xl': '11px',      // 11px: hero window / modals
        'modal': '11px',
        '3xl': '18px',      // 18px: large panels
        'panel': '18px',
        'full': '9999px',   // 50%: avatars, indicator dots
      },
      fontSize: {
        'page-title': ['32px', { lineHeight: '1.2', letterSpacing: '-1.2px', fontWeight: '500' }],
        'card-title': ['16px', { lineHeight: '1.3', letterSpacing: '-0.2px', fontWeight: '600' }],
        'card-modal-title': ['22px', { lineHeight: '1.3', fontWeight: '600' }],
        'section-heading': ['16px', { lineHeight: '1.4', fontWeight: '600' }],
        'body-copy': ['14px', { lineHeight: '1.55', fontWeight: '400' }],
        'compact-label': ['13px', { lineHeight: '1.4', fontWeight: '500' }],
        'eyebrow-label': ['11px', { letterSpacing: '1.4px', fontWeight: '700' }],
        'kpi-value': ['28px', { lineHeight: '1.1', letterSpacing: '-0.8px', fontWeight: '500' }],
        'button-label': ['14px', { lineHeight: '1.4', fontWeight: '700' }],
        'nav-link': ['14px', { lineHeight: '1.5', fontWeight: '500' }],
      },
      fontFamily: {
        sans: ['"Wix Madefor Display"', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        'premium': '0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05), 0 10px 15px -3px rgba(0, 0, 0, 0.03)',
        'glass': '0 8px 32px 0 rgba(31, 38, 135, 0.07)',
      },
      backgroundImage: {
        'login-gradient': 'radial-gradient(circle at bottom right, rgba(20, 184, 166, 0.15) 0%, rgba(2, 6, 23, 1) 40%)',
      }
    },
  },
  plugins: [],
}
