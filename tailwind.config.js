/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        /* Map shadcn semantics → existing Caliper tokens (colors unchanged) */
        border: 'var(--line)',
        input: 'var(--line)',
        ring: 'var(--focus-ring, var(--brand-primary))',
        background: 'var(--bg)',
        foreground: 'var(--ink)',
        primary: {
          DEFAULT: 'var(--brand-primary)',
          foreground: 'var(--brand-primary-contrast)',
        },
        secondary: {
          DEFAULT: 'var(--bg-sunk)',
          foreground: 'var(--ink-soft)',
        },
        destructive: {
          DEFAULT: 'var(--bad)',
          foreground: '#ffffff',
        },
        muted: {
          DEFAULT: 'var(--bg-sunk)',
          foreground: 'var(--muted)',
        },
        accent: {
          DEFAULT: 'var(--accent-soft)',
          foreground: 'var(--accent-ink)',
        },
        popover: {
          DEFAULT: 'var(--surface)',
          foreground: 'var(--ink)',
        },
        card: {
          DEFAULT: 'var(--surface)',
          foreground: 'var(--ink)',
        },
      },
      borderRadius: {
        lg: 'var(--radius-lg)',
        md: 'var(--radius)',
        sm: 'var(--radius-sm)',
      },
      fontFamily: {
        sans: ['var(--font-b)', 'var(--font-inter)', 'Inter', 'system-ui', 'sans-serif'],
        display: ['var(--font-h)', 'var(--font-inter)', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
}
