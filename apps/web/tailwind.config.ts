import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#070b14',
        surface: '#0f172a',
        edge: '#23314d'
      }
    }
  },
  plugins: []
};

export default config;
