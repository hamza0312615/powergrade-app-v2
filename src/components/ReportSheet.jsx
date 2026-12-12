import React from 'react'
import { useLang } from '../lib/i18n.jsx'
import IVChart from './IVChart.jsx'
import GradeRing from './GradeRing.jsx'
import { SunLogo } from './icons.jsx'
import { genuineCurve, testQualityScore } from '../lib/physics.js'

// The one-page PDF report sheet (feature 24): a fixed-width, A4-proportioned
// document rendered off-screen by the Result screen and photographed into a
// PDF by lib/report.js — the same html-to-image pipeline as the Passport.
// Deliberately free of entrance animations: what you see is exactly what
// prints. Solar Theme throughout, PowerGrade branding top and bottom.
const rs = (n) => `Rs ${Math.round(n).toLocaleString('en-PK')}`
const HONEST_LINE = 'Electrically invisible cracks can be missed. This is not a lab certificate.'

const VERDICTS = {
  A: 'Genuine and healthy — this panel earns its sticker. Paying close to full price is fair.',
  B: 'A good panel with real loss — buy it, but only at the fair price below.',
  C: 'A weak panel — the sticker overpromises. Do not pay full price.',
  Reject: 'Reject it — this panel has lost too much of its power to be worth buying.',
}

function Bar({ label, claim, real, unit, digits = 0 }) {
  const { t } = useLang()
  const max = Math.max(claim, real)
  const diff = claim ? ((real - claim) / claim) * 100 : 0
  const tone = diff >= -10 ? '#2E9E5B' : diff >= -25 ? '#FF8F00' : '#D64541'
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="text-[13px] font-semibold" style={{ color: '#3D4A5C' }}>{t(label)}</p>
        <p className="text-[12.5px] font-bold" style={{ color: tone }}>{diff.toFixed(1)}% vs claim</p>
      </div>
      <div className="mt-1.5 space-y-1.5">
        {[
          { tag: 'FACTORY', v: claim, c: '#039BE5' },
          { tag: 'REAL', v: real, c: tone },
        ].map((row) => (
          <div key={row.tag} className="flex items-center gap-2">
            <span className="w-16 text-[10.5px] font-bold tracking-wide" style={{ color: '#7A6A4F' }}>{row.tag}</span>
            <div className="flex-1 h-3.5 rounded-full overflow-hidden" style={{ background: '#FFF8EC' }}>
              <div className="h-full rounded-full" style={{ width: `${(row.v / max) * 100}%`, background: row.c }} />
            </div>
            <span className="w-20 text-right font-bold text-[13.5px]" style={{ color: '#14467C', fontFamily: '"Space Grotesk", sans-serif' }}>
              {row.v.toFixed(digits)}{unit}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function ReportSheet({ data }) {
  const { t } = useLang()
  const { result, inputs, record } = data
  const { labelW } = inputs
  const genuine = genuineCurve({ labelW, labelIsc: inputs.labelIsc, labelVoc: inputs.labelVoc })
  const quality = testQualityScore(result, { labelIsc: inputs.labelIsc, labelW })
  const trueW = Math.round(result.correctedPmax)
  const stamp = result.gradable === false
    ? `Sticker says ${labelW}W. Raw peak in this light: ${Math.round(result.pmax)}W — too little sun to grade.`
    : result.health >= 90
    ? `Sticker says ${labelW}W. Physics says ${trueW}W — a genuine ${labelW}W-class panel.`
    : result.wattClass < labelW
      ? `Sticker says ${labelW}W. Physics says ${trueW}W — really a ${result.wattClass}W-class panel.`
      : `Sticker says ${labelW}W. Physics says ${trueW}W.`
  const dateStr = new Date(record?.date || Date.now()).toLocaleString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
  const readings = [
    { k: 'VOC', v: `${result.voc.toFixed(1)}V` },
    { k: 'ISC', v: `${result.isc.toFixed(2)}A` },
    { k: 'VMP', v: `${result.vmp.toFixed(1)}V` },
    { k: 'IMP', v: `${result.imp.toFixed(2)}A` },
    { k: t('FILL FACTOR'), v: result.ff.toFixed(2) },
    { k: t('BACK TEMP'), v: result.tempC != null ? `${result.tempC.toFixed(0)}°C` : '—' },
  ]
  const disp = { fontFamily: '"Space Grotesk", sans-serif' }

  return (
    <div style={{ width: 760, background: '#FFF8EC', color: '#3D4A5C', fontFamily: 'Inter, sans-serif' }}>
      {/* Header band */}
      <div className="panel-graphic relative overflow-hidden" style={{ padding: '26px 34px' }}>
        <div className="panel-cells absolute inset-0 opacity-50" />
        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl flex items-center justify-center" style={{ width: 46, height: 46, background: 'linear-gradient(135deg,#FFB300,#FF8F00)' }}>
              <SunLogo size={27} />
            </div>
            <div>
              <p style={{ ...disp, fontWeight: 700, color: '#FFFFFF', fontSize: 21, letterSpacing: '0.04em', lineHeight: 1.1 }}>
                POWERGRADE <span style={{ color: '#FFB300' }}>{t('TEST REPORT')}</span>
              </p>
              <p style={{ color: 'rgba(255,255,255,0.78)', fontSize: 12.5, marginTop: 2 }}>{t('Software lies. Physics doesn’t.')}</p>
            </div>
          </div>
          <div className="text-right">
            <p style={{ color: 'rgba(255,255,255,0.72)', fontSize: 11, fontWeight: 700, letterSpacing: '0.12em' }}>{t('TESTED')}</p>
            <p style={{ color: '#FFFFFF', fontSize: 13, fontWeight: 600, marginTop: 2 }}>{dateStr}</p>
            <p style={{ color: '#29B6F6', fontSize: 12.5, fontWeight: 700, marginTop: 4 }}>DNA {result.dna}</p>
          </div>
        </div>
      </div>

      <div style={{ padding: '24px 34px 28px' }}>
        {/* Identity + stamp */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.14em', color: '#7A6A4F' }}>{t('PANEL UNDER TEST')}</p>
            <p style={{ ...disp, fontWeight: 600, color: '#14467C', fontSize: 19, marginTop: 4 }}>
              {[inputs.brand, inputs.model].filter(Boolean).join(' · ') || t('Unnamed panel')}
            </p>
            <p style={{ fontSize: 13, color: '#7A6A4F', marginTop: 2 }}>
              Serial {inputs.serial || '—'} · Label {labelW}W
              {inputs.labelVoc != null ? ` · Label Voc ${inputs.labelVoc}V` : ''}
              {inputs.labelIsc != null ? ` · Label Isc ${inputs.labelIsc}A` : ''}
            </p>
          </div>
          <div style={{ background: '#FFFDF8', borderRadius: 999, padding: 4, boxShadow: '0 4px 14px rgba(180,120,20,0.10)' }}>
            <GradeRing grade={result.grade} health={result.health} size={74} />
          </div>
        </div>

        <p style={{ ...disp, fontWeight: 700, color: '#14467C', fontSize: 20, lineHeight: 1.3, marginTop: 16 }}>{stamp}</p>

        {/* Curve */}
        <div style={{ background: '#FFFDF8', borderRadius: 22, boxShadow: '0 10px 30px rgba(180,120,20,0.10)', padding: '16px 18px 10px', marginTop: 18 }}>
          <div className="flex items-center justify-between">
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.14em', color: '#7A6A4F' }}>{(record?.demo || record?.source === 'demo') ? t('DEMO I-V CURVE (SIMULATED)') : t('THE MEASURED I-V CURVE')}</p>
            <div className="flex gap-4" style={{ fontSize: 10.5, fontWeight: 700 }}>
              <span style={{ color: '#FF8F00' }}>— MEASURED</span>
              <span style={{ color: '#039BE5' }}>- - GENUINE (LABEL)</span>
            </div>
          </div>
          <IVChart measured={result.points} genuine={genuine} showGenuine showGap />
        </div>

        {/* Headline stats */}
        <div className="grid grid-cols-4 gap-2.5" style={{ marginTop: 16 }}>
          {[
            { k: t('TRUE POWER'), v: `${trueW}W` },
            { k: t('HEALTH'), v: `${result.health.toFixed(1)}%` },
            { k: t('GRADE'), v: result.grade === 'Reject' ? t('REJECT') : result.grade === 'No grade' ? t('NO GRADE') : result.grade },
            { k: t('FAIR PRICE'), v: result.gradable === false ? '—' : rs(result.fairPrice) },
          ].map((s) => (
            <div key={s.k} style={{ background: '#FFFDF8', borderRadius: 16, boxShadow: '0 4px 14px rgba(180,120,20,0.08)', padding: '12px 8px', textAlign: 'center' }}>
              <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: '#7A6A4F' }}>{s.k}</p>
              <p style={{ ...disp, fontWeight: 700, color: '#14467C', fontSize: 19, marginTop: 3 }}>{s.v}</p>
            </div>
          ))}
        </div>

        {/* Readings */}
        <div className="grid grid-cols-6 gap-2" style={{ marginTop: 10 }}>
          {readings.map((r) => (
            <div key={r.k} style={{ background: '#FFFDF8', borderRadius: 14, padding: '9px 4px', textAlign: 'center' }}>
              <p style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: '0.08em', color: '#7A6A4F' }}>{r.k}</p>
              <p style={{ ...disp, fontWeight: 700, color: '#14467C', fontSize: 14.5, marginTop: 2 }}>{r.v}</p>
            </div>
          ))}
        </div>

        {/* Claim vs real + verdict side by side */}
        <div className="grid grid-cols-2 gap-4" style={{ marginTop: 16 }}>
          <div style={{ background: '#FFFDF8', borderRadius: 22, boxShadow: '0 10px 30px rgba(180,120,20,0.10)', padding: '16px 18px' }}>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.14em', color: '#7A6A4F' }}>{t('FACTORY CLAIM VS REAL')}</p>
            <div style={{ marginTop: 12 }}>
              <Bar label="Power" claim={labelW} real={result.correctedPmax} unit="W" />
            </div>
            {inputs.labelVoc != null && (
              <div style={{ marginTop: 14 }}>
                <Bar label="Open-circuit voltage" claim={inputs.labelVoc} real={result.voc} unit="V" digits={1} />
              </div>
            )}
            <p style={{ fontSize: 12, color: '#7A6A4F', marginTop: 12 }}>
              {t('Test quality')} {quality.score}/100 — {t(quality.verdict)}
            </p>
          </div>
          <div style={{ background: '#FFFDF8', borderRadius: 22, boxShadow: '0 10px 30px rgba(180,120,20,0.10)', padding: '16px 18px' }}>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.14em', color: '#7A6A4F' }}>{t('THE VERDICT')}</p>
            <p style={{ fontSize: 13.5, lineHeight: 1.55, marginTop: 10 }}>{t(VERDICTS[result.grade])}</p>
            <p style={{ fontSize: 13, lineHeight: 1.55, marginTop: 8 }}>{result.fault.text}</p>
            {inputs.askingRs != null && (
              <p style={{ fontSize: 13, marginTop: 8 }}>
                Seller asks <span style={{ textDecoration: 'line-through' }}>{rs(inputs.askingRs)}</span>
                {result.saved > 0 && <> — <span style={{ color: '#2E9E5B', fontWeight: 700 }}>you saved {rs(result.saved)}</span></>}
              </p>
            )}
            <p style={{ fontSize: 12.5, marginTop: 8 }}>{t('Fair price at Rs {rate}/W × {w} true watts.', { rate: result.rateRsPerW, w: trueW })}</p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-end justify-between" style={{ marginTop: 20 }}>
          <p style={{ fontSize: 11.5, color: '#7A6A4F', fontStyle: 'italic', maxWidth: 480 }}>{t(HONEST_LINE)}</p>
          <p style={{ ...disp, fontWeight: 700, color: '#14467C', fontSize: 12.5, letterSpacing: '0.06em' }}>
            POWERGRADE · PANEL DNA {result.dna}
          </p>
        </div>
      </div>
    </div>
  )
}
