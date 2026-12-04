/** @type {import('tailwindcss').Config} */
const c = (v) => `rgb(var(--c-${v}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-dark="true"]'],
  theme: {
    extend: {
      colors: {
        primary: c('primary'),
        deep: c('deep'),
        cream: c('cream'),
        latte: c('latte'),
        coffee: c('coffee'),
        rose: c('rose'),
        gold: c('gold'),
        surface: c('surface'),
        income: c('income'),
        expense: c('expense'),
        warning: c('warning'),
        muted: c('muted'),
        ink: c('ink'),
        line: c('line'),
      },
      fontFamily: {
        script: ['"Dancing Script"', 'cursive'],
        serif: ['"Be Vietnam Pro"', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'Arial', 'sans-serif'],
        sans: ['"Be Vietnam Pro"', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'Arial', 'sans-serif'],
      },
      borderRadius: { card: '22px' },
      boxShadow: {
        card: '0 1px 2px rgb(var(--c-deep) / 0.04), 0 8px 24px -6px rgb(var(--c-deep) / 0.10)',
        pop: '0 8px 32px rgb(var(--c-ink) / 0.16)',
      },
    },
  },
  plugins: [],
};
