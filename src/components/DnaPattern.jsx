import React from 'react'

// Panel DNA visual pattern: the curve fingerprint drawn as five sky bars —
// normalised current at 15/35/55/75/90% of Voc. Two panels never share the
// same shape, just like a fingerprint. Sky = DNA/genuine data (theme law).
export default function DnaPattern({ samples, height = 44 }) {
  if (!samples || !samples.length) return null
  const w = 132
  const bw = 16
  const gap = (w - bw * samples.length) / (samples.length + 1)
  return (
    <svg width={w} height={height} role="img" aria-label="Panel DNA curve fingerprint pattern">
      {samples.map((s, i) => {
        const h = Math.max(3, s * (height - 6))
        return (
          <rect
            key={i}
            x={gap + i * (bw + gap)}
            y={height - h}
            width={bw}
            height={h}
            rx={4}
            fill={i % 2 ? '#29B6F6' : '#039BE5'}
            opacity={0.55 + 0.45 * s}
          />
        )
      })}
    </svg>
  )
}
