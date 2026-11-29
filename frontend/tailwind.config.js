/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#e8f0ff',
          100: '#d0e2ff',
          200: '#a6c9ff',
          300: '#7cb0ff',
          400: '#5297ff',
          500: '#287eff',
          600: '#1e66e8',
          700: '#1852c4',
          800: '#13419d',
          900: '#0f3176',
        },
        secondary: {
          50: '#e6e0ff',
          100: '#ccc3ff',
          200: '#9e8cff',
          300: '#7165ff',
          400: '#433eff',
          500: '#1617ff',
          600: '#0c0ecc',
          700: '#090ba3',
          800: '#07087a',
          900: '#050651',
        },
      },
    },
  },
  plugins: [],
}