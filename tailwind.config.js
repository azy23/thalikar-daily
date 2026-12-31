/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        parchment: {
          light: '#FAF4E6',
          DEFAULT: '#F3E8D2',
          dark: '#E6D5B4',
          deep: '#D8C299',
        },
        ink: {
          DEFAULT: '#2B2118',
          muted: '#5E4B3A',
          faint: '#87715B',
        },
        crimson: {
          DEFAULT: '#7A241C',
          dark: '#5A1812',
          soft: '#F6E4E1',
        },
        brass: {
          DEFAULT: '#9A7432',
          soft: '#F5EEDB',
        },
        rule: '#B9A079',
      },
      fontFamily: {
        myanmar: ['"Noto Serif Myanmar"', '"Padauk"', 'Georgia', 'serif'],
        ui: ['"Padauk"', '"Noto Serif Myanmar"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        press: '0 2px 0 rgba(43, 33, 24, 0.25)',
        paper: '0 10px 30px rgba(43, 33, 24, 0.12)',
      },
    },
  },
  plugins: [],
};