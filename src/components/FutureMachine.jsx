import React, { useMemo, useState } from 'react'
import IVChart from './IVChart.jsx'
import { futureProjection, genuineCurve } from '../lib/physics.js'
import { useLang } from '../lib/i18n.jsx'

// Future Machine (feature 21, spec §8e.2): drag the years and watch this
// panel's curve shrink. Degradation follows the spec's health bands
// (physics.degradationRate); the money line is the spec's — the gap
// between the sticker and the future truth, priced at the test's own rate.

const rs = (n) => `Rs ${Math.round(n).toLocaleString('en-PK')}`

export default function FutureMachine({ result, inputs }) {
  const { t } = useLang()
  const [years, setYears] = useState(0)
  const projection = useMemo(
    () => futureProjection(result, { labelW: inputs.labelW, rateRsPerW: result.rateRsPerW }),
    [result, inputs.labelW],
  )
  const genuine = useMemo(
    () => genuineCurve({ labelW: inputs.labelW, labelIsc: inputs.labelIsc, labelVoc: inputs.labelVoc }),
    [inputs.labelW, inputs.labelIsc, inputs.labelVoc],
  )
  const at = projection.at(years)
  const band = result.health >= 90 ? t('healthy panels fade slowest') : result.health >= 75 ? t('mid-health panels fade at the standard rate') : t('weak panels fade fastest')

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[13px] text-ink">
          {t('Fading at')} <span className="font-bold text-navy">{(projection.rate * 100).toFixed(1)}% {t('a year')}</span> — {band}.
        </p>
        <p className="font-display font-bold text-navy text-[15px] whitespace-nowrap">+{years} {years === 1 ? t('YEAR') : t('YEARS')}</p>
      </div>

      <input
        type="range" min="0" max="10" step="1" value={years}
        onChange={(e) => setYears(Number(e.target.value))}
        className="w-full accent-[#FF8F00] mt-3"
        aria-label="Years into the future"
      />
      <div className="flex justify-between text-[10.5px] font-bold text-warmgrey -mt-0.5">
        <span>{t('TODAY')}</span><span>{t('+5 YRS')}</span><span>{t('+10 YRS')}</span>
      </div>

      <div className="mt-3">
        <IVChart
          measured={at.points}
          genuine={genuine}
          showGenuine
          showPmax={false}
          caption={t('Amber — this panel in +{y} years · Sky dashed — a genuine {w}W panel today.', { y: years, w: inputs.labelW })}
        />
      </div>

      <div className="flex items-end justify-between mt-2">
        <div>
          <p className="text-[12px] font-semibold text-ink">{years === 0 ? t('True power today') : `True power in ${years} ${years === 1 ? 'year' : 'years'}`}</p>
          <p className="font-display font-bold text-navy text-[28px] leading-none mt-1">{Math.round(at.futurePmax)}W</p>
        </div>
        <div className="text-right">
          <p className="text-[12px] font-semibold text-ink">{t('Health then')}</p>
          <p className="font-display font-bold text-navy text-[20px] leading-none mt-1.5">{(at.futurePmax / inputs.labelW * 100).toFixed(1)}%</p>
        </div>
      </div>

      {years > 0 && (
        <p className="text-[13.5px] text-ink leading-relaxed mt-3.5">
          {years === 10 ? (
            <>Value gap vs sticker in 10 years: <span className="font-display font-bold text-bad">{rs(projection.moneyLoss10)}</span> — the sticker promises {inputs.labelW}W for a decade; physics delivers {Math.round(at.futurePmax)}W by then.</>
          ) : (
            <>By +{years} years the value gap vs the sticker is about <span className="font-display font-bold text-bad">{rs(at.moneyLoss)}</span> at Rs {result.rateRsPerW}/W. Drag to +10 for the full decade.</>
          )}
        </p>
      )}
      {years === 0 && (
        <p className="text-[12.5px] text-warmgrey mt-3.5">{t('Drag the slider — every panel fades, but a panel that starts weak gives up its watts years earlier.')}</p>
      )}
    </div>
  )
}
