import React, { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { nextLiveReading, getBoxState, onBoxStateChange } from '../lib/engine.js'
import { sunStability } from '../lib/physics.js'
import { useLang } from '../lib/i18n.jsx'

const WINDOW = 60 // seconds of telemetry kept on screen

// Live Multimeter Mode (feature 15, full build): live panel voltage +
// back temperature streaming ~1/s, a 60-second scrolling graph (cyan
// voltage, amber temperature), a STABLE SUN indicator judged from the
// stream's own variance, and a RUN TEST shortcut. The stream comes from
// engine.nextLiveReading — the ESP32 box when connected this session,
// the demo stream otherwise, and it says which, honestly.
export default function Live({ onNavigate }) {
  const { t } = useLang()
  const [readings, setReadings] = useState([])
  const [src, setSrc] = useState(() => (getBoxState().status === 'connected' ? 'esp32' : 'demo'))
  const [note, setNote] = useState(null)
  const lastTemp = useRef(null)

  useEffect(() => onBoxStateChange((s) => {
    if (s.status !== 'connected') setSrc('demo')
  }), [])

  useEffect(() => {
    let busy = false
    let stop = false
    const tick = async () => {
      if (busy || stop) return
      busy = true
      try {
        const r = await nextLiveReading()
        if (stop) return
        if (r.t != null) lastTemp.current = r.t
        setReadings((prev) => [...prev.slice(-(WINDOW - 1)), { v: r.v, t: r.t != null ? r.t : null }])
        setSrc(r.source)
        setNote(r.fallbackReason ? `The box stopped answering — ${r.fallbackReason} Showing the demo stream.` : null)
      } finally {
        busy = false
      }
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => { stop = true; clearInterval(id) }
  }, [])

  const now = readings[readings.length - 1]
  const stability = sunStability(readings.slice(-20).map((r) => r.v))

  const series = (key) => {
    const pts = readings.map((r, idx) => ({ idx, val: r[key] })).filter((pt) => pt.val != null)
    if (pts.length < 2) return ''
    const vals = pts.map((pt) => pt.val)
    let min = Math.min(...vals)
    let max = Math.max(...vals)
    const minSpan = key === 'v' ? 1.0 : 2.0
    if (max - min < minSpan) { const mid = (max + min) / 2; min = mid - minSpan / 2; max = mid + minSpan / 2 }
    const pad = (max - min) * 0.15
    min -= pad; max += pad
    const n = Math.max(1, readings.length - 1)
    return pts.map((pt) => {
      const x = 1 + (pt.idx / n) * 98
      const y = 33 - ((pt.val - min) / (max - min)) * 30
      return `${x.toFixed(1)},${y.toFixed(1)}`
    }).join(' ')
  }
  const range = (key, unit, digits) => {
    const vals = readings.map((r) => r[key]).filter((v) => v != null)
    if (!vals.length) return '—'
    return `${Math.min(...vals).toFixed(digits)}–${Math.max(...vals).toFixed(digits)}${unit}`
  }

  const sunTone = stability.state === 'stable' ? 'text-good'
    : stability.state === 'variable' ? 'text-amber-text' : 'text-warmgrey'
  const sunDot = stability.state === 'stable' ? 'bg-good'
    : stability.state === 'variable' ? 'bg-amber' : 'bg-warmgrey'

  return (
    <div className="px-5 pt-6 pb-28 space-y-5">
      <header>
        <h1 className="font-display font-bold text-navy text-[24px]">{t('Live Multimeter')}</h1>
        <p className="text-[13px] text-warmgrey mt-0.5">
          {src === 'esp32'
            ? t('Streaming from your ESP32 box — the real panel, once a second.')
            : t('The box as a live solar multimeter — demo stream until the box connects in the Test tab.')}
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <section className="card p-4">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{t('VOLTAGE')}</p>
          <p className="font-display font-bold text-sky text-[30px] leading-none mt-2">
            {now ? now.v.toFixed(1) : '—'}<span className="text-[18px]">V</span>
          </p>
          <p className="text-[11.5px] text-warmgrey mt-1.5">{t('Panel, live')}</p>
        </section>
        <section className="card p-4">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{t('BACK TEMP')}</p>
          <p className="font-display font-bold text-amber-deep text-[30px] leading-none mt-2">
            {now && now.t != null ? now.t.toFixed(1) : '—'}<span className="text-[18px]">°C</span>
          </p>
          <p className="text-[11.5px] text-warmgrey mt-1.5">{src === 'esp32' ? (now && now.t != null ? t('DS18B20 sensor') : t('No temp sensor reading')) : t('Demo temperature')}</p>
        </section>
      </div>

      <section className="card p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{t('LAST 60 SECONDS')}</p>
          <span className={`flex items-center gap-1.5 text-[11px] font-bold ${sunTone}`}>
            <span className={`w-2 h-2 rounded-full ${sunDot} animate-pulse`} /> {t(stability.label)}
          </span>
        </div>
        <div className="flex gap-3 text-[10.5px] font-bold mt-3">
          <span className="flex items-center gap-1 text-sky"><span className="w-4 h-[3px] rounded bg-sky inline-block" /> {t('VOLTAGE')}</span>
          <span className="flex items-center gap-1 text-amber-deep"><span className="w-4 h-[3px] rounded bg-amber-deep inline-block" /> {t('TEMP')}</span>
          <span className="ml-auto text-warmgrey font-semibold normal-case tracking-normal">
            {src === 'esp32' ? t('ESP32 BOX') : t('DEMO STREAM')}
          </span>
        </div>
        <svg viewBox="0 0 100 36" className="w-full h-28 mt-2" preserveAspectRatio="none" aria-hidden="true">
          {[6, 18, 30].map((gy) => (
            <line key={gy} x1="0" x2="100" y1={gy} y2={gy} stroke="#F0E2C4" strokeWidth="0.4" />
          ))}
          {readings.length >= 2 && (
            <>
              <polyline points={series('v')} fill="none" stroke="#039BE5" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              <polyline points={series('t')} fill="none" stroke="#FF8F00" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </>
          )}
        </svg>
        <p className="text-[12px] text-warmgrey">
          {t('Voltage {v} · Temp {t} over the last minute. Shade, clouds and heat show up here before they show up in a test — test when the sun reads STABLE.', { v: range('v', 'V', 1), t: range('t', '°C', 1) })}
        </p>
        {note && <p className="text-[12.5px] font-semibold text-amber-text mt-2.5">{note}</p>}
      </section>

      <motion.button
        whileTap={{ scale: 0.97 }}
        onClick={() => onNavigate('test')}
        className="btn-amber w-full py-4 rounded-card shadow-amberGlow text-[16px] tracking-wide"
      >
        {t('RUN TEST')}
      </motion.button>
    </div>
  )
}
