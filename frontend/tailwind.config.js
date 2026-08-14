/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        dark: {
          50: '#f8fafc',
          100: '#1e293b',
          200: '#1a2234',
          300: '#151c2c',
          400: '#111827',
          500: '#0b0f19',
          600: '#080b12',
        },
        accent: {
          DEFAULT: '#06b6d4',
          blue: '#3b82f6',
          green: '#10b981',
          purple: '#8b5cf6',
          orange: '#f59e0b',
        }
      },
      backgroundImage: {
        'gradient-accent': 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)',
        'gradient-login': 'linear-gradient(135deg, #0b0f19 0%, #111827 50%, #0b0f19 100%)',
      }
    },
  },
  plugins: [],
}
