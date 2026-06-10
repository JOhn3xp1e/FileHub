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
        primary: {
          DEFAULT: '#2563EB',
          light: '#3B82F6',
          dark: '#1D4ED8',
        },
        secondary: {
          DEFAULT: '#8F46E8',
          light: '#A16BE8',
          dark: '#7E3FD0',
        },
        tertiary: {
          DEFAULT: '#BE4D00',
          light: '#D47F4A',
          dark: '#A63D00',
        },
        neutral: {
          DEFAULT: '#73757B',
          light: '#9CA3AF',
          lighter: '#E5E7EB',
          lightest: '#F3F4F6',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
