/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./apps/**/*.{html,js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: 'rgb(var(--bg-rgb) / <alpha-value>)',
        surface: 'rgb(var(--surface-rgb) / <alpha-value>)',
        'surface-hi': 'rgb(var(--surface-hi-rgb) / <alpha-value>)',
        line: 'rgb(var(--line-rgb) / <alpha-value>)',
        'input-line': 'rgb(var(--input-line-rgb) / <alpha-value>)',
        accent: 'rgb(var(--accent-rgb) / <alpha-value>)',
        'accent-hi': 'rgb(var(--accent-hi-rgb) / <alpha-value>)',
        heading: 'rgb(var(--heading-rgb) / <alpha-value>)',
        ink: 'rgb(var(--text-rgb) / <alpha-value>)',
        muted: 'rgb(var(--muted-rgb) / <alpha-value>)',
        danger: 'rgb(var(--danger-rgb) / <alpha-value>)',
        'danger-soft': 'rgb(var(--danger-soft-rgb) / <alpha-value>)',
        tsel: 'rgb(var(--tsel-rgb) / <alpha-value>)',
        'tsel-hi': 'rgb(var(--tsel-hi-rgb) / <alpha-value>)',
        'tsel-soft': 'rgb(var(--tsel-soft-rgb) / <alpha-value>)',
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans Variable"',
          '"Plus Jakarta Sans"',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
      },
      maxWidth: {
        app: '1240px',
      },
      boxShadow: {
        'btn-primary': '0 4px 14px -4px rgba(91, 192, 190, 0.28)',
        'btn-primary-hover': '0 6px 18px -4px rgba(91, 192, 190, 0.36)',
        'btn-tsel': '0 4px 14px -4px rgba(217, 45, 58, 0.28)',
        'btn-tsel-hover': '0 6px 18px -4px rgba(217, 45, 58, 0.36)',
        'card-hover':
          '0 16px 36px -20px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.14)',
        'modal-accent':
          '0 24px 64px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.08)',
        'modal-tsel':
          '0 24px 64px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.08)',
      },
    },
  },
  plugins: [],
}
