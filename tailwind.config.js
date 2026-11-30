/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './App.jsx',
    './main.jsx'
  ],
  theme: {
    extend: {
      colors: {
        bg: '#F7F7F4',
        surface: '#FFFFFF',
        'surface-secondary': '#F1F2EF',
        'text-primary': '#202522',
        'text-secondary': '#626B65',
        border: '#E3E6E1',
        primary: '#315C4B',
        'status-unconfirmed': '#FFB300',
        'status-confirmed': '#2E7D32',
        'status-error': '#C62828'
      },
      fontFamily: {
        sans: ['"Segoe UI Variable Display"', '"Segoe UI"', '"Nirmala UI"', '"Noto Sans Devanagari"', 'system-ui', '-apple-system', 'sans-serif']
      }
    }
  },
  plugins: []
};
