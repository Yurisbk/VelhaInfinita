// Theme colors are RGB triplets in CSS variables (src/index.css), redefined by [data-theme='light'].
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#6366f1',
        secondary: '#ec4899',
        page: token('page'),
        card: token('card'),
        fg: token('fg'),
        accent: token('accent'),
        gold: token('gold'),
        win: token('win'),
        loss: token('loss'),
        danger: token('danger'),
        warn: token('warn'),
        'piece-x': token('piece-x'),
        'piece-o': token('piece-o'),
      },
    },
  },
  plugins: [],
};
