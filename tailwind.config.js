/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#101B2D', soft: '#46546A', faint: '#66748A' },
        line: { DEFAULT: '#D9E1EC', strong: '#B9C5D6' },
        shelf: '#EEF3F9',
        brand: { 50: '#EDF4FE', 100: '#D6E6FC', 200: '#ADCDF9', 500: '#2F80E8', 600: '#1F66D6', 700: '#1850AE', 800: '#143F88', 900: '#0F2F66' },
        gold: { 50: '#FFF7E0', 100: '#FEEBB8', 300: '#F9CF63', 400: '#F5BC33', 700: '#8A5A00' },
      },
      fontFamily: {
        sans: ['"Figtree Variable"', 'system-ui', 'sans-serif'],
        display: ['"Gabarito Variable"', '"Figtree Variable"', 'system-ui', 'sans-serif'],
      },
      boxShadow: { lift: '0 12px 32px -12px rgb(16 27 45 / 0.28)' },
      keyframes: {
        rise: { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'none' } },
        slide: { from: { transform: 'translateX(24px)', opacity: 0 }, to: { transform: 'none', opacity: 1 } },
      },
      animation: { rise: 'rise .22s ease-out both', slide: 'slide .2s ease-out both' },
    },
  },
  plugins: [],
};
