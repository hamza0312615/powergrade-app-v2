import React from 'react'
import { motion } from 'framer-motion'
import { useCountUp } from '../lib/hooks.js'
import { useLang } from '../lib/i18n.jsx'

// How It Works (feature 25): three ideas, each with its own small living
// diagram — the capacitor charging and sweeping, the curve drawing itself,
// the health gauge filling. Lightweight SVG + Framer Motion only; the
// numbers in the gauge are the spec's worked example (187W, 74.8%).

// 01 — a panel feeds a capacitor; the charge fills, then one sweep drags
// the panel from open circuit to short circuit and a dot rides the curve.
function SweepAnimation() {
  return (
    <svg viewBox="0 0 320 128" className="w-full" role="img" aria-label="Animation: a capacitor charges from the panel, then sweeps its curve">
      {/* panel */}
      <rect x="6" y="28" width="52" height="72" rx="5" fill="#14467C" />
      {[0, 1, 2, 3].map((r) => (
        <line key={`pr${r}`} x1="6" x2="58" y1={46 + r * 18} y2={46 + r * 18} stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" />
      ))}
      {[0, 1].map((c) => (
        <line key={`pc${c}`} x1={23 + c * 17} x2={23 + c * 17} y1="28" y2="100" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" />
      ))}
      {/* sun over the panel */}
      <motion.g
        animate={{ opacity: [0.45, 1, 0.45] }} transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        stroke="#FF8F00" strokeWidth="2" strokeLinecap="round"
      >
        <circle cx="32" cy="13" r="4.5" fill="#FFB300" stroke="none" />
        <path d="M32 3v3M32 20v3M22 13h3M39 13h3M25 6l2 2M37 18l2 2M39 6l-2 2M27 18l-2 2" />
      </motion.g>
      {/* wire panel → capacitor */}
      <path d="M58 64 H104" stroke="#7A6A4F" strokeWidth="2" />
      {/* capacitor: two plates, charge fills between them, then drains */}
      <line x1="108" y1="42" x2="108" y2="88" stroke="#14467C" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="118" y1="42" x2="118" y2="88" stroke="#14467C" strokeWidth="3.5" strokeLinecap="round" />
      <motion.rect
        x="109.5" width="7" fill="#FFB300" opacity="0.85"
        animate={{ y: [88, 52, 52, 88], height: [0, 36, 36, 0] }}
        transition={{ duration: 3, times: [0, 0.38, 0.52, 0.92], repeat: Infinity, repeatDelay: 0.5, ease: 'easeInOut' }}
      />
      <text x="113" y="106" textAnchor="middle" fontSize="9" fontWeight="700" fill="#7A6A4F">CAPACITOR</text>
      {/* wire capacitor → chart */}
      <path d="M118 64 H168" stroke="#7A6A4F" strokeWidth="2" />
      {/* mini I-V axes + curve */}
      <line x1="172" y1="22" x2="172" y2="102" stroke="#EAD9AE" strokeWidth="1.5" />
      <line x1="172" y1="102" x2="312" y2="102" stroke="#EAD9AE" strokeWidth="1.5" />
      <path d="M172 34 L252 37 Q282 40 296 62 Q306 80 310 100" fill="none" stroke="#F0C569" strokeWidth="2" />
      <motion.circle
        r="4.5" fill="#FF8F00" stroke="#FFFDF8" strokeWidth="2"
        animate={{ cx: [172, 215, 252, 282, 300, 310], cy: [34, 35.5, 37, 44, 68, 100], opacity: [0, 1, 1, 1, 1, 0] }}
        transition={{ duration: 3, times: [0, 0.45, 0.58, 0.72, 0.85, 0.97], repeat: Infinity, repeatDelay: 0.5, ease: 'easeInOut' }}
      />
      <text x="242" y="118" textAnchor="middle" fontSize="9" fontWeight="700" fill="#7A6A4F">ONE SWEEP · ~1 SECOND</text>
    </svg>
  )
}

// 02 — the measured curve draws itself; the genuine curve and the red
// lost-watts gap appear behind it; the peak pulses.
function CurveAnimation() {
  const measured = 'M36 30 L206 34 Q256 38 278 66 Q296 92 302 122'
  const genuine = 'M36 22 L220 25 Q268 28 290 56 Q304 82 308 112'
  const gap = `${genuine} L302 122 L206 34 L36 30 Z`
  return (
    <svg viewBox="0 0 320 148" className="w-full" role="img" aria-label="Animation: an I-V curve drawing itself, with the gap to a genuine panel shaded">
      <defs>
        <linearGradient id="guideAmber" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FFB300" />
          <stop offset="100%" stopColor="#FF8F00" />
        </linearGradient>
      </defs>
      <line x1="36" y1="14" x2="36" y2="126" stroke="#EAD9AE" strokeWidth="1.5" />
      <line x1="36" y1="126" x2="312" y2="126" stroke="#EAD9AE" strokeWidth="1.5" />
      <text x="30" y="18" textAnchor="end" fontSize="9" fontWeight="700" fill="#7A6A4F">A</text>
      <text x="312" y="140" textAnchor="end" fontSize="9" fontWeight="700" fill="#7A6A4F">V</text>
      <motion.path
        d={gap} fill="#D64541"
        animate={{ opacity: [0, 0, 0.13, 0.13, 0] }} transition={{ duration: 4.4, times: [0, 0.45, 0.6, 0.9, 1], repeat: Infinity }}
      />
      <path d={genuine} fill="none" stroke="#039BE5" strokeWidth="2" strokeDasharray="6 4" opacity="0.85" />
      <motion.path
        d={measured} fill="none" stroke="url(#guideAmber)" strokeWidth="2.8" strokeLinecap="round"
        animate={{ pathLength: [0, 1, 1, 1] }} transition={{ duration: 4.4, times: [0, 0.45, 0.92, 1], repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.circle
        cx="252" cy="40" fill="#14467C" stroke="#FFFDF8" strokeWidth="2"
        animate={{ r: [3.5, 6, 3.5], opacity: [0, 1, 1] }} transition={{ duration: 1.8, repeat: Infinity, delay: 2 }}
      />
      <motion.text
        x="255" y="86" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#D64541" letterSpacing="0.08em"
        animate={{ opacity: [0, 0, 1, 1, 0] }} transition={{ duration: 4.4, times: [0, 0.55, 0.65, 0.9, 1], repeat: Infinity }}
      >
        LOST WATTS
      </motion.text>
      <motion.text
        x="252" y="26" textAnchor="middle" fontSize="9" fontWeight="800" fill="#14467C"
        animate={{ opacity: [0, 0, 1, 1, 0] }} transition={{ duration: 4.4, times: [0, 0.45, 0.55, 0.9, 1], repeat: Infinity }}
      >
        Pmax
      </motion.text>
    </svg>
  )
}

// 03 — the health gauge fills to the worked example's 74.8%, and the fair
// price lands under it.
function GaugeAnimation() {
  const { t } = useLang()
  const health = useCountUp(74.8, { duration: 1600, decimals: 1 })
  return (
    <div>
      <svg viewBox="0 0 200 112" className="w-full max-w-[230px] mx-auto" role="img" aria-label="Animation: a health gauge filling to 74.8 percent">
        <defs>
          <linearGradient id="gaugeAmber" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFB300" />
            <stop offset="100%" stopColor="#FF8F00" />
          </linearGradient>
        </defs>
        <path d="M24 100 A76 76 0 0 1 176 100" fill="none" stroke="#F6ECD4" strokeWidth="13" strokeLinecap="round" />
        <motion.path
          d="M24 100 A76 76 0 0 1 176 100" fill="none" stroke="url(#gaugeAmber)" strokeWidth="13" strokeLinecap="round"
          initial={{ pathLength: 0 }}
          whileInView={{ pathLength: 0.748 }}
          viewport={{ amount: 0.7 }}
          transition={{ duration: 1.6, ease: 'easeOut' }}
        />
        <text x="100" y="88" textAnchor="middle" fontSize="27" fontWeight="700" fill="#14467C" fontFamily='"Space Grotesk", sans-serif'>
          {health.toFixed(1)}%
        </text>
        <text x="100" y="108" textAnchor="middle" fontSize="8.5" fontWeight="700" letterSpacing="0.12em" fill="#7A6A4F">HEALTH</text>
      </svg>
      <motion.p
        initial={{ opacity: 0, y: 6 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ amount: 0.7 }} transition={{ delay: 1.1, duration: 0.5 }}
        className="text-center font-display font-bold text-navy text-[15px] -mt-1"
      >
        {t('187 true watts → fair price Rs 17,765')}
      </motion.p>
    </div>
  )
}

const STEPS = [
  {
    n: '01', title: 'The Capacitor Sweep', Animation: SweepAnimation,
    text: 'The box charges a capacitor bank from the panel in under a second — the panel is dragged from open circuit to short circuit in one sweep.',
  },
  {
    n: '02', title: 'The I-V Curve', Animation: CurveAnimation,
    text: 'Every point of that sweep is a voltage and a current. Plotted together they draw the panel\'s true fingerprint — no label can fake this curve.',
  },
  {
    n: '03', title: 'Health & Fair Price', Animation: GaugeAnimation,
    text: 'The peak of the curve is the panel\'s real watts. Against the label that gives health % and a grade — and at Rs 95 a watt, its honest price.',
  },
]

const HARDWARE = [
  { k: 'The tester box', v: 'ESP32 + capacitor bank — it takes the sweep in about a second' },
  { k: 'The senses', v: 'ACS712 current sensor, a voltage divider, and a DS18B20 temperature sensor on the panel\'s back' },
  { k: 'The connection', v: 'Two crocodile clips on the panel, Wi-Fi from the box to this phone' },
  { k: 'No box yet?', v: 'Demo Mode runs the whole app on simulated panels — every screen works before any hardware exists' },
]

export default function Guide() {
  const { t } = useLang()
  return (
    <div className="px-5 pt-6 pb-28 space-y-5">
      <header>
        <h1 className="font-display font-bold text-navy text-[24px]">{t('How It Works')}</h1>
        <p className="text-[13px] text-warmgrey mt-0.5">{t('Three ideas. That is the whole machine.')}</p>
      </header>
      {STEPS.map(({ n, title, Animation, text }) => (
        <section key={n} className="card p-5">
          <p className="font-display font-bold text-amber-text text-[13px] tracking-widest">{n}</p>
          <h2 className="font-display font-semibold text-navy text-[18px] mt-1">{t(title)}</h2>
          <div className="bg-ivory rounded-2xl mt-3 px-3 py-2">
            <Animation />
          </div>
          <p className="text-[13.5px] text-ink leading-relaxed mt-3">{t(text)}</p>
        </section>
      ))}

      <section className="card p-5">
        <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{t('WHAT YOU NEED')}</p>
        <div className="mt-3 space-y-3">
          {HARDWARE.map((h) => (
            <div key={t(h.k)} className="flex gap-3">
              <p className="font-display font-bold text-navy text-[13.5px] w-[104px] shrink-0">{t(h.k)}</p>
              <p className="text-[13px] text-ink leading-relaxed">{t(h.v)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-card border-2 border-dashed border-[#EAD9AE] p-5">
        <p className="text-[11px] font-bold tracking-[0.14em] text-amber-text">{t('HONEST LIMITS')}</p>
        <p className="text-[13px] text-ink mt-1.5">{t('Electrically invisible cracks can be missed. This is not a lab certificate.')}</p>
      </section>
    </div>
  )
}
