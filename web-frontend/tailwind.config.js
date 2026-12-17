/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        sidebar: '#1E0A3C',
        accent: '#6B21A8',
        accentLight: '#9333EA',
        success: '#16a34a',
        warning: '#d97706',
        danger: '#dc2626',
        info: '#2563eb',
        neutral: '#6b7280',
      },
    },
  },
  plugins: [],
};
