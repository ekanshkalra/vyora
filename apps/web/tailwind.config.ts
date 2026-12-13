import type { Config } from 'tailwindcss';

const withAlpha = (name: string) => `rgb(var(${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-geist-sans)', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--font-geist-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      colors: {
        canvas: withAlpha('--bg-canvas-rgb'),
        subtle: withAlpha('--bg-subtle-rgb'),
        secondary: withAlpha('--bg-secondary-rgb'),
        elevated: withAlpha('--bg-elevated-rgb'),
        border: withAlpha('--border-rgb'),
        'border-strong': withAlpha('--border-strong-rgb'),
        accent: withAlpha('--accent-rgb'),
        'accent-hover': withAlpha('--accent-hover-rgb'),
        'accent-ink': withAlpha('--accent-ink-rgb'),
        'accent-secondary': withAlpha('--accent-secondary-rgb'),
        success: withAlpha('--success-rgb'),
        warning: withAlpha('--warning-rgb'),
        error: withAlpha('--error-rgb')
      }
    }
  },
  plugins: []
};

export default config;
