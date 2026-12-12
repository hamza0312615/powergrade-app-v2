import React from 'react'
import { useLang } from '../lib/i18n.jsx'
import { motion } from 'framer-motion'

// Hand-drawn SVG I-V chart (spec §6 prefers hand-drawn SVG for the draw-on
// animation). Solar Theme law: measured curve amber, genuine/factory curve
// sky blue, the lost-watts gap shaded red.
//
// Props:
//   measured  — [{v, i}] sweep points (the truth)
//   genuine   — [{v, i}] reference curve, or null
//   reveal    — 0..1, fraction of the measured curve drawn (point by point)
//   showGenuine / showGap — fade the reference curve / red gap in (Result reveal)
//   caption   — small line under the chart

const W = 340
const H = 196
const PAD = { l: 38, r: 16, t: 18, b: 26 }

function interpI(points, v) {
  if (v <= points[0].v) return points[0].i
  for (let k = 1; k < points.length; k++) {
    if (points[k].v >= v) {
      const a = points[k - 1]
      const b = points[k]
      const f = b.v === a.v ? 0 : (v - a.v) / (b.v - a.v)
      return a.i + (b.i - a.i) * f
    }
  }
  return 0
}

function toPath(pts, x, y) {
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.v).toFixed(1)},${y(p.i).toFixed(1)}`).join(' ')
}

export default function IVChart({ measured, genuine = null, reveal = 1, showGenuine = false, showGap = false, showPmax = true, caption = null }) {
  const { t } = useLang()
  if (!measured || measured.length < 2) return null
  const all = genuine ? [...measured, ...genuine] : measured
  const maxV = Math.max(...all.map((p) => p.v)) * 1.04
  const maxI = Math.max(...all.map((p) => p.i)) * 1.12
  const x = (v) => PAD.l + (v / maxV) * (W - PAD.l - PAD.r)
  const y = (i) => H - PAD.b - (i / maxI) * (H - PAD.t - PAD.b)

  const n = Math.max(2, Math.ceil(reveal * measured.length))
  const drawn = measured.slice(0, n)
  const pmaxPt = drawn.reduce((best, p) => (p.v * p.i > best.v * best.i ? p : best), drawn[0])

  // Lost-watts gap: sample both curves on a common voltage grid.
  let gapPath = null
  let gapLabel = null
  if (genuine) {
    const vTop = Math.min(measured[measured.length - 1].v, genuine[genuine.length - 1].v)
    const S = 30
    const top = []
    const bottom = []
    for (let k = 0; k <= S; k++) {
      const v = (vTop * k) / S
      top.push([x(v), y(interpI(genuine, v))])
      bottom.push([x(v), y(interpI(measured, v))])
    }
    gapPath =
      top.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') +
      bottom.reverse().map((p) => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') +
      ' Z'
    const lv = vTop * 0.86
    gapLabel = { x: x(lv), y: (y(interpI(genuine, lv)) + y(interpI(measured, lv))) / 2 }
  }

  const gridV = [0, 0.5, 1].map((f) => f * maxV)
  const gridI = [0, 0.5, 1].map((f) => f * maxI)

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="I-V curve chart">
        <defs>
          <linearGradient id="ivAmber" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFB300" />
            <stop offset="100%" stopColor="#FF8F00" />
          </linearGradient>
        </defs>

        {/* grid + axis labels */}
        {gridI.map((gv, i) => (
          <g key={`h${i}`}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(gv)} y2={y(gv)} stroke="#F0E2C4" strokeWidth="1" />
            <text x={PAD.l - 5} y={y(gv) + 3} textAnchor="end" fontSize="8.5" fill="#7A6A4F">{gv.toFixed(gv < 2 ? 1 : 0)}</text>
          </g>
        ))}
        {gridV.map((gv, i) => (
          <g key={`v${i}`}>
            <line x1={x(gv)} x2={x(gv)} y1={PAD.t} y2={H - PAD.b} stroke="#F6ECD4" strokeWidth="1" />
            <text x={Math.min(W - PAD.r - 2, Math.max(PAD.l + 2, x(gv)))} y={H - 8} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'} fontSize="8.5" fill="#7A6A4F">{gv.toFixed(0)}</text>
          </g>
        ))}
        <text x={W - PAD.r} y={PAD.t - 4} textAnchor="end" fontSize="8.5" fontWeight="700" fill="#7A6A4F">V →</text>
        <text x={6} y={PAD.t + 2} fontSize="8.5" fontWeight="700" fill="#7A6A4F">A</text>

        {/* lost-watts gap */}
        {genuine && gapPath && (
          <motion.path
            d={gapPath} fill="#D64541"
            initial={{ opacity: 0 }} animate={{ opacity: showGap ? 0.13 : 0 }} transition={{ duration: 0.6 }}
          />
        )}
        {genuine && gapLabel && (
          <motion.g initial={{ opacity: 0 }} animate={{ opacity: showGap ? 1 : 0 }} transition={{ duration: 0.5, delay: 0.15 }}>
            <text x={gapLabel.x} y={gapLabel.y + 3} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#D64541" letterSpacing="0.08em">
              {t('LOST WATTS')}
            </text>
          </motion.g>
        )}

        {/* genuine reference curve (sky) */}
        {genuine && (
          <motion.path
            d={toPath(genuine, x, y)} fill="none" stroke="#039BE5" strokeWidth="2" strokeDasharray="6 4" strokeLinejoin="round"
            initial={{ opacity: 0 }} animate={{ opacity: showGenuine ? 1 : 0 }} transition={{ duration: 0.6 }}
          />
        )}

        {/* measured curve (amber) */}
        <path
          d={toPath(drawn, x, y)} fill="none" stroke="url(#ivAmber)" strokeWidth="2.6"
          strokeLinejoin="round" strokeLinecap="round"
          style={{ filter: 'drop-shadow(0 2px 5px rgba(255,143,0,0.35))' }}
        />

        {/* Pmax marker once the sweep is complete — Round 7: a soft amber
            halo behind the dot gives the peak point depth/glow */}
        {reveal >= 1 && showPmax && (
          <g>
            <circle cx={x(pmaxPt.v)} cy={y(pmaxPt.i)} r="10.5" fill="#FFB300" opacity="0.16" />
            <circle cx={x(pmaxPt.v)} cy={y(pmaxPt.i)} r="6.5" fill="#FFB300" opacity="0.28" />
            <circle cx={x(pmaxPt.v)} cy={y(pmaxPt.i)} r="4" fill="#14467C" stroke="#FFFDF8" strokeWidth="2" />
            <text x={Math.min(W - 42, Math.max(48, x(pmaxPt.v)))} y={Math.max(10, y(pmaxPt.i) - 9)} textAnchor="middle" fontSize="9" fontWeight="800" fill="#14467C">
              Pmax {(pmaxPt.v * pmaxPt.i).toFixed(0)}W
            </text>
          </g>
        )}
      </svg>
      {caption && <p className="text-[11.5px] text-warmgrey mt-1">{t(caption)}</p>}
    </div>
  )
}
