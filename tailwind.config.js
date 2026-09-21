/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        marine: {
          950: '#030810',
          900: '#060d17',
          850: '#0b192c',
          800: '#112239',
          700: '#1b3353',
        },
        cyan: {
          brand: '#00adb5',
          neon: '#00fff5',
        },
        amber: {
          gold: '#f5a623',
        }
      },
      fontFamily: {
        vazir: ['Vazirmatn', 'system-ui', 'sans-serif'],
      },
      animation: {
        'radar-sweep': 'radarSweep 2.2s cubic-bezier(0.4, 0, 0.2, 1) infinite',
        'sonar-ping': 'sonarPing 2.5s cubic-bezier(0, 0, 0.2, 1) infinite',
      },
      keyframes: {
        radarSweep: {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
        sonarPing: {
          '0%': { transform: 'scale(0.3)', opacity: '0.9' },
          '80%': { transform: 'scale(2.2)', opacity: '0' },
          '100%': { transform: 'scale(2.5)', opacity: '0' },
        },
      }
    },
  },
  plugins: [],
}