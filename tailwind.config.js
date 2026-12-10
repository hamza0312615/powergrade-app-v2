/** @type {import('tailwindcss').Config} */
// PowerGrade Solar Theme — design tokens are LAW (see BUILD_PLAN.md §1).
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#FFF8EC',        // app base
        card: '#FFFDF8',         // warm-white card surface
        cream: '#FFF3D6',        // soft amber tint surface
        navy: '#14467C',         // solar-cell navy — headings, key numbers
        ink: '#3D4A5C',          // body text
        warmgrey: '#7A6A4F',     // muted captions (Round 6: darkened from #8A7B5F — ≥4.5:1 on ivory for small text)
        amber: {
          light: '#FFB300',      // gradient start
          DEFAULT: '#FFA000',
          deep: '#FF8F00',       // gradient end
          text: '#A65A00',       // deepened amber for small text labels (Round 6 contrast pass)
        },
        sky: {
          DEFAULT: '#039BE5',    // live data, factory curve
          light: '#29B6F6',
          pale: '#E1F5FE',
        },
        good: '#2E9E5B',
        bad: '#D64541',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        warm: '0 10px 30px rgba(180, 120, 20, 0.10)',
        warmSm: '0 4px 14px rgba(180, 120, 20, 0.08)',
        amberGlow: '0 12px 32px rgba(255, 143, 0, 0.35)',
      },
      borderRadius: {
        card: '22px',
      },
    },
  },
  plugins: [],
}
