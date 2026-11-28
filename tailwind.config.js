/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        stone: {
          DEFAULT: '#D9D3C9',
          50: '#FAF9F6',
          100: '#F4F1EC',
          200: '#E5DED5',
          300: '#D9D3C9',
          400: '#BFB7AA',
          500: '#9A9389',
          600: '#77746E',
        },
        moss: {
          DEFAULT: '#222A22',
          950: '#171D19',
          900: '#222A22',
          800: '#2E382E',
          700: '#3D493D',
          600: '#4F5D4F',
        },
        coral: {
          DEFAULT: '#FF5C7A',
          50: '#FFF1F4',
          100: '#FBE2E7',
          200: '#FFC5D0',
          300: '#FF9AB0',
          400: '#FF7893',
          500: '#FF5C7A',
          600: '#E64262',
          700: '#C42D4C',
        },
        status: {
          success: '#368A65',
          warning: '#E9A23B',
          error: '#D94A54',
        },
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        card: '0 8px 30px -12px rgba(23, 29, 25, 0.08)',
        'card-hover': '0 18px 44px -16px rgba(23, 29, 25, 0.14)',
        coral: '0 12px 32px -10px rgba(255, 92, 122, 0.32)',
      },
      borderRadius: {
        xl: '1rem',
        '2xl': '1.25rem',
        '3xl': '1.75rem',
      },
    },
  },
  plugins: [],
};

