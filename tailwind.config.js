/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Monochrome palette from the Figma redesign. `ink` is the accent
        // (dark pills, primary buttons, dark cards); the numbered steps are the
        // greys used for text, borders and surfaces.
        ink: {
          DEFAULT: '#1C1C1E',
          950: '#0B0B0C',
          900: '#1C1C1E',
          800: '#2C2C2E',
          700: '#3A3A3C',
          600: '#48484A',
          500: '#636366',
          400: '#8E8E93',
          300: '#AEAEB2',
          200: '#C7C7CC',
          150: '#D1D1D6',
          100: '#E5E5EA',
          50: '#F2F2F7',
          25: '#F7F7F9',
        },
      },
      borderRadius: {
        '4xl': '1.75rem', // 28px — cards
        '5xl': '2.5rem', // 40px — the glass app container
      },
      boxShadow: {
        card: '0 8px 24px rgba(0, 0, 0, 0.04)',
        'card-dark': '0 16px 36px rgba(0, 0, 0, 0.18)',
        glass: '0 30px 80px rgba(0, 0, 0, 0.08)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
