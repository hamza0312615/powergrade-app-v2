import React from 'react'
import { xrayPattern } from '../lib/physics.js'
import { useLang } from '../lib/i18n.jsx'

// Cell Fault X-Ray (feature 22, spec §8e.3): the panel drawn as its 6×12
// cell grid, lit by the curve's fault signature. The physics decides which
// cells light up (physics.xrayPattern); this component only draws it.
// The caption is the spec's honest line — the X-Ray reads curve shape, it
// does not see inside the panel.

const ROWS = 6
const COLS = 12

const MODE_LINES = {
  step: 'One section glows — the step in the curve says a section of this panel is switching out. Suspected weak section.',
  dim: 'The whole panel is dimmed — current is low everywhere, the classic picture of soiling or weak cells throughout.',
  row: 'One row is dark — a shorted row drags the voltage down exactly like this.',
  even: 'Every cell glows evenly — the curve carries no fault signature.',
}

export default function CellXRay({ result }) {
  const { t } = useLang()
  const pattern = xrayPattern(result)
  const { mode, cols, darkRow } = pattern

  const cellStyle = (r, c) => {
    if (mode === 'step' && c >= cols[0] && c <= cols[1]) return 'bg-bad xray-pulse'
    if (mode === 'row' && r === darkRow) return 'bg-[#0F3560]'
    if (mode === 'dim') return 'bg-navy opacity-30'
    if (mode === 'even') return 'bg-[#1D5C99] shadow-[inset_0_0_0_1px_rgba(255,179,0,0.35)]'
    return 'bg-navy'
  }

  return (
    <div>
      <div className="rounded-2xl bg-navy/5 p-3">
        <div className="grid grid-cols-12 gap-[3px]" role="img" aria-label="Panel cell grid showing the suspected fault area">
          {Array.from({ length: ROWS }, (_, r) =>
            Array.from({ length: COLS }, (_, c) => (
              <div key={`${r}-${c}`} className={`aspect-square rounded-[3px] ${cellStyle(r, c)}`} />
            )),
          )}
        </div>
      </div>
      <p className="text-[13px] text-ink leading-relaxed mt-3">{t(MODE_LINES[mode])}</p>
      <p className="text-[12px] text-warmgrey italic mt-1.5">{t('Suspected area — estimated from curve shape.')}</p>
    </div>
  )
}
