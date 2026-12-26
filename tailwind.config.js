// Every color and typeface comes from src/themes.css, which gives each side of the app its own.
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: token('ink'), soft: token('ink-soft'), faint: token('ink-faint') },
        line: { DEFAULT: token('line'), strong: token('line-strong') },
        shelf: token('shelf'),
        card: token('card'),
        deep: { DEFAULT: token('deep'), soft: token('deep-soft') },
        'on-deep': token('on-deep'),
        side: token('side'),
        'on-side': token('on-side'),
        accent: { DEFAULT: token('accent'), soft: token('accent-soft'), tint: token('accent-tint'), wash: token('accent-wash') },
        'on-accent': token('on-accent'),
        chart: { DEFAULT: token('chart'), soft: token('chart-soft') },
        link: { DEFAULT: token('link'), wash: token('link-wash'), line: token('link-line') },
      },
      fontFamily: { sans: ['var(--font-body)', 'system-ui', 'sans-serif'], display: ['var(--font-display)', 'system-ui', 'sans-serif'] },
      // Corners are cut card, not soft app cards. Only round things (counts, avatars) stay round.
      borderRadius: { sm: '2px', DEFAULT: '2px', md: '3px', lg: '3px', xl: '4px', '2xl': '6px' },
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
