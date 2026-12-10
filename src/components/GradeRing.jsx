import React, { useId } from 'react'

// Grade ring rendered as a sun: amber-gradient arc showing health %,
// grade letter in solar-cell navy at the centre. Round 7 gave the sun
// depth: a soft radial core glowing behind the arc and a warm drop
// shadow under the ring, so it reads as a small sun rather than a flat
// donut. A Reject ring glows red instead of amber.
export default function GradeRing({ grade, health, size = 76 }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const stroke = 7
  const r = (size - stroke) / 2 - 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(100, health || 0))
  const rejected = grade === 'Reject'
  const colour = rejected ? '#D64541' : null
  const glow = rejected ? 'rgba(214,69,65,0.30)' : 'rgba(255,143,0,0.32)'
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Grade ${grade}, health ${pct.toFixed(1)} percent`}>
      <svg
        width={size} height={size} className="-rotate-90"
        style={{ filter: `drop-shadow(0 3px 7px ${glow})` }}
      >
        <defs>
          <linearGradient id={`sunGrad${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFB300" />
            <stop offset="100%" stopColor="#FF8F00" />
          </linearGradient>
          <radialGradient id={`sunCore${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={rejected ? '#D64541' : '#FFB300'} stopOpacity="0.20" />
            <stop offset="70%" stopColor={rejected ? '#D64541' : '#FFB300'} stopOpacity="0.07" />
            <stop offset="100%" stopColor={rejected ? '#D64541' : '#FFB300'} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r + stroke / 2} fill={`url(#sunCore${uid})`} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#F3E3C2" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={colour || `url(#sunGrad${uid})`} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (c * pct) / 100}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display font-bold text-navy leading-none" style={{ fontSize: grade === 'No grade' ? size * 0.2 : size * 0.34 }}>
          {rejected ? '✕' : grade === 'No grade' ? '—' : grade}
        </span>
        <span className="text-[10px] font-semibold text-warmgrey leading-none mt-0.5">{pct.toFixed(1)}%</span>
      </div>
    </div>
  )
}
