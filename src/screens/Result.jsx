import React, { useEffect, useRef, useState } from 'react'
import { animate, motion } from 'framer-motion'
import GradeRing from '../components/GradeRing.jsx'
import IVChart from '../components/IVChart.jsx'
import CellXRay from '../components/CellXRay.jsx'
import FutureMachine from '../components/FutureMachine.jsx'
import ReportSheet from '../components/ReportSheet.jsx'
import { SpeakerIcon, StopIcon, PdfIcon } from '../components/icons.jsx'
import { fakeLabelAlarm, genuineCurve, testQualityScore, DATASET_ATTRIBUTION } from '../lib/physics.js'
import { playAlarmBeep } from '../lib/sound.js'
import { verdictText, speakVerdict, stopSpeaking, speechAvailable, findUrduVoice } from '../lib/verdict.js'
import { reportPdfBlob, reportFileName } from '../lib/report.js'
import { useCountUp } from '../lib/hooks.js'

const rs = (n) => `Rs ${Math.round(n).toLocaleString('en-PK')}`
const HONEST_LINE = 'Electrically invisible cracks can be missed. This is not a lab certificate.'

const VERDICTS = {
  A: 'Genuine and healthy — this panel earns its sticker. Paying close to full price is fair.',
  B: 'A good panel with real loss — buy it, but only at the fair price below.',
  C: 'A weak panel — the sticker overpromises. Do not pay full price.',
  Reject: 'Reject it — this panel has lost too much of its power to be worth buying.',
}

// One Claim-vs-Real pair: factory bar (sky) over measured bar (tone by truth).
function ClaimBars({ title, unit, claim, real, digits = 0 }) {
  const max = Math.max(claim, real)
  const diff = claim ? ((real - claim) / claim) * 100 : 0
  const tone = diff >= -10 ? '#2E9E5B' : diff >= -25 ? '#FF8F00' : '#D64541'
  const fmt = (v) => `${v.toFixed(digits)}${unit}`
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="text-[12.5px] font-semibold text-ink">{title}</p>
        <p className="text-[12px] font-bold" style={{ color: tone }}>{diff.toFixed(1)}% vs claim</p>
      </div>
      <div className="mt-2 space-y-1.5">
        <div className="flex items-center gap-2">
          <span className="w-14 text-[10.5px] font-bold tracking-wide text-warmgrey">FACTORY</span>
          <div className="flex-1 h-3.5 bg-ivory rounded-full overflow-hidden">
            <motion.div className="h-full rounded-full bg-sky" initial={{ width: 0 }} animate={{ width: `${(claim / max) * 100}%` }} transition={{ duration: 0.8, ease: 'easeOut' }} />
          </div>
          <span className="w-16 text-right font-display font-bold text-navy text-[13px]">{fmt(claim)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-14 text-[10.5px] font-bold tracking-wide text-warmgrey">REAL</span>
          <div className="flex-1 h-3.5 bg-ivory rounded-full overflow-hidden">
            <motion.div className="h-full rounded-full" style={{ background: tone }} initial={{ width: 0 }} animate={{ width: `${(real / max) * 100}%` }} transition={{ duration: 0.8, delay: 0.15, ease: 'easeOut' }} />
          </div>
          <span className="w-16 text-right font-display font-bold text-navy text-[13px]">{fmt(real)}</span>
        </div>
      </div>
    </div>
  )
}

export default function Result({ resultData: data, onNavigate, onOpenPassport }) {
  const [reveal, setReveal] = useState(0)
  const [stage, setStage] = useState(2) // headline visible immediately; chart still animates

  // Voice Verdict (feature 24): language toggle + speaking state. The
  // Urdu-voice check is live — voices load asynchronously, so listen for
  // voiceschanged and keep the small print honest about what will read.
  const [voiceLang, setVoiceLang] = useState('en')
  const [speaking, setSpeaking] = useState(false)
  const [hasUrduVoice, setHasUrduVoice] = useState(false)
  useEffect(() => {
    if (!speechAvailable()) return undefined
    const update = () => setHasUrduVoice(!!findUrduVoice(window.speechSynthesis.getVoices()))
    update()
    window.speechSynthesis.addEventListener?.('voiceschanged', update)
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', update)
  }, [])
  // Leaving the screen silences the verdict — no voice talking over Home.
  useEffect(() => () => stopSpeaking(), [])

  // PDF report (feature 24): the sheet lives off-screen (mounted below);
  // download and share both build from the same rendered blob.
  const sheetRef = useRef(null)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfNote, setPdfNote] = useState('')

  const result = data?.result
  const inputs = data?.inputs
  const pmaxCount = useCountUp(result ? result.correctedPmax : 0, { duration: 1300 })
  const healthCount = useCountUp(result ? result.health : 0, { duration: 1300, decimals: 1 })

  // Reveal choreography: measured curve draws → genuine curve + lost-watts
  // gap fade in → the identity stamp springs in.
  useEffect(() => {
    if (!result) return undefined
    const controls = animate(0, 1, { duration: 0.6, ease: 'easeInOut', onUpdate: (v) => setReveal(v) })
    const t1 = setTimeout(() => setStage(2), 60)
    const t2 = setTimeout(() => setStage(2), 120)
    return () => { controls.stop(); clearTimeout(t1); clearTimeout(t2) }
  }, [result])

  if (!data || !result) {
    return (
      <div className="px-5 pt-6 pb-28 space-y-5">
        <h1 className="font-display font-bold text-navy text-[24px]">Test Result</h1>
        <section className="card p-5">
          <p className="text-[14px] text-ink">No test yet this session. Run a sweep and the full result — curve, reveal, fair price — lands here.</p>
          <button onClick={() => onNavigate('test')} className="btn-amber w-full py-3.5 rounded-card shadow-warmSm text-[15px] mt-4">GO TO TEST</button>
        </section>
      </div>
    )
  }

  const { labelW } = inputs
  const quality = testQualityScore(result, { labelIsc: inputs.labelIsc, labelW })
  const genuine = genuineCurve({ labelW, labelIsc: inputs.labelIsc, labelVoc: inputs.labelVoc })
  const alarm = result.gradable && fakeLabelAlarm(labelW, result.wattClass, result.health)

  const toggleSpeak = () => {
    if (speaking) {
      stopSpeaking()
      setSpeaking(false)
      return
    }
    const r = speakVerdict(verdictText(result, inputs, voiceLang), {
      lang: voiceLang,
      onEnd: () => setSpeaking(false),
    })
    if (r.ok) setSpeaking(true)
  }

  const downloadPdf = async () => {
    if (pdfBusy) return
    setPdfBusy(true)
    setPdfNote('')
    try {
      const blob = await reportPdfBlob(sheetRef.current)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = reportFileName(data.record)
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
      setPdfNote('PDF report saved to downloads — one page, ready to print or send.')
    } catch {
      setPdfNote('The PDF could not be built on this browser — the Passport image share carries the same truth.')
    } finally {
      setPdfBusy(false)
    }
  }

  const sharePdf = async () => {
    if (pdfBusy) return
    setPdfBusy(true)
    setPdfNote('')
    try {
      const blob = await reportPdfBlob(sheetRef.current)
      const file = new File([blob], reportFileName(data.record), { type: 'application/pdf' })
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'PowerGrade Test Report' })
        setPdfNote('Report shared.')
      } else {
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = reportFileName(data.record)
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 4000)
        setPdfNote('This browser cannot share files directly — the PDF was downloaded instead, ready to attach.')
      }
    } catch (err) {
      if (err && err.name === 'AbortError') setPdfNote('')
      else setPdfNote('Sharing did not work on this browser — use Download PDF instead.')
    } finally {
      setPdfBusy(false)
    }
  }
  const trueW = Math.round(result.correctedPmax)
  const stamp = !result.gradable
    ? `Sticker says ${labelW}W. Raw peak in this light: ${Math.round(result.pmax)}W — too little sun to grade.`
    : result.health >= 90
    ? `Sticker says ${labelW}W. Physics says ${trueW}W — a genuine ${labelW}W-class panel.`
    : result.wattClass < labelW
      ? `Sticker says ${labelW}W. Physics says ${trueW}W — really a ${result.wattClass}W-class panel.`
      : `Sticker says ${labelW}W. Physics says ${trueW}W.`

  const readings = [
    { k: 'VOC', v: `${result.voc.toFixed(1)}V` },
    { k: 'ISC', v: `${result.isc.toFixed(2)}A` },
    { k: 'VMP', v: `${result.vmp.toFixed(1)}V` },
    { k: 'IMP', v: `${result.imp.toFixed(2)}A` },
    { k: 'FILL FACTOR', v: result.ff.toFixed(2) },
    { k: 'BACK TEMP', v: result.tempC != null ? `${result.tempC.toFixed(0)}°C` : '—' },
  ]

  return (
    <div className="px-5 pt-6 pb-28 space-y-5">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button onClick={() => onNavigate(data.origin === 'history' ? 'history' : 'test')} aria-label="Back" className="h-11 px-4 rounded-full bg-card shadow-warmSm flex items-center justify-center gap-1 text-navy font-display font-bold text-[14px] shrink-0">‹ Back</button>
          <h1 className="font-display font-bold text-navy text-[22px]">Test Result</h1>
        </div>
        <span className="text-[11px] font-bold text-sky bg-sky-pale px-2.5 py-1 rounded-full">DNA {result.dna}</span>
      </header>

      <p className="text-[12.5px] text-warmgrey -mt-2">
        {[inputs.brand, inputs.model, inputs.serial].filter(Boolean).join(' · ') || 'Unnamed panel'}
        {' · '}{new Date(data.record.date).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
      </p>
      {(data.record?.demo || data.record?.source === 'demo') && (
        <p className="-mt-3"><span className="text-[10.5px] font-bold text-amber-text bg-cream px-2.5 py-1 rounded-full">DEMO DATA</span></p>
      )}
      {data.live && data.sourceNote && (
        <p className="text-[12px] font-semibold text-sky -mt-3">{data.sourceNote}</p>
      )}

      {!result.gradable && (
        <section className="rounded-card border-2 border-amber bg-cream p-4" role="alert">
          <p className="font-display font-bold text-navy text-[16px]">{result.lowSun ? 'Too little sun to grade — raw peak only' : 'Approximate result — no grade'}</p>
          <p className="text-[12.5px] text-ink mt-1">{result.gradeReason} Raw peak {Math.round(result.pmax)}W at Isc {result.isc.toFixed(2)}A. No grade, fair price or savings are claimed from this test.</p>
        </section>
      )}

      {/* Fake Label Alarm — pulsing banner + beep (feature 23). The beep
          fires only from this button's tap: browsers refuse audio that no
          user gesture asked for, and so do we. */}
      {alarm && stage >= 2 && (
        <motion.section
          initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
          className="alarm-pulse rounded-card border-2 bg-[#FDECEA] p-4"
          role="alert"
        >
          <p className="font-display font-bold text-bad text-[16px]">⚠ FAKE LABEL SUSPECTED</p>
          <p className="text-[12.5px] text-ink mt-1">
            The measured class ({result.wattClass}W) sits two or more classes below the sticker ({labelW}W). Show this screen to the seller before any money moves.
          </p>
          <button
            onClick={() => playAlarmBeep()}
            className="mt-3 px-4 py-2.5 rounded-full btn-bad font-display font-bold text-[13px] flex items-center gap-2"
          >
            <SpeakerIcon size={16} /> SOUND THE ALARM
          </button>
        </motion.section>
      )}

      {/* True Identity Reveal */}
      <section className="card p-5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">TRUE IDENTITY REVEAL</p>
          <div className="flex gap-3 text-[10.5px] font-bold">
            <span className="flex items-center gap-1 text-amber-text"><span className="w-4 h-[3px] rounded bg-amber inline-block" /> MEASURED</span>
            <span className="flex items-center gap-1 text-sky"><span className="w-4 border-t-2 border-dashed border-sky inline-block" /> GENUINE</span>
          </div>
        </div>
        <div className="mt-3">
          <IVChart measured={result.correctedPoints || result.points} genuine={genuine} reveal={reveal} showGenuine showGap caption={result.sunCorrected ? `Sunlight-corrected curve (raw peak ${Math.round(result.pmax)}W × ${result.correctionFactor.toFixed(2)}).` : `Raw measured curve (peak ${Math.round(result.pmax)}W).`} />
        </div>
        {stage >= 2 && (
          <motion.p
            initial={{ scale: 1.7, opacity: 0, rotate: -3 }}
            animate={{ scale: 1, opacity: 1, rotate: -1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 17 }}
            className="font-display font-bold text-navy text-[19px] leading-snug mt-3 origin-left"
          >
            {stamp}
          </motion.p>
        )}
      </section>

      {/* Headline numbers */}
      {stage >= 2 && (
        <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="card p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">TRUE POWER (PMAX)</p>
              <p className="font-display font-bold text-navy text-[40px] leading-none mt-2">
                {Math.round(pmaxCount)}<span className="text-[22px]">W</span>
              </p>
              <p className="text-[12.5px] text-warmgrey mt-2 leading-relaxed">
                {!result.gradable
                  ? 'Raw peak only — no grade claimed in this light.'
                  : result.sunCorrected
                    ? 'Sunlight-normalised estimate — assumes low current is weather, not damage.'
                    : 'Raw peak — sunlight not corrected (no label Isc).'}
              </p>
              <motion.span
                initial={{ scale: 2, opacity: 0, rotate: -10 }}
                animate={{ scale: 1, opacity: 1, rotate: -3 }}
                transition={{ type: 'spring', stiffness: 300, damping: 15, delay: 0.25 }}
                className="inline-block mt-3 px-3 py-1 rounded-lg border-[2.5px] font-display font-bold text-[15px] tracking-wide"
                style={{
                  color: result.grade === 'Reject' ? '#D64541' : '#14467C',
                  borderColor: result.grade === 'Reject' ? '#D64541' : '#FFB300',
                  background: result.grade === 'Reject' ? '#FDECEA' : '#FFF3D6',
                }}
              >
                {result.grade === 'No grade' ? 'NO GRADE — RETEST IN SUN' : `GRADE ${result.grade === 'Reject' ? '✕ REJECT' : result.grade}`}
              </motion.span>
            </div>
            <div className="text-center shrink-0">
              <GradeRing grade={result.grade} health={healthCount} size={96} />
              <p className="text-[10.5px] font-bold tracking-wide text-warmgrey mt-1">HEALTH</p>
            </div>
          </div>
        </motion.section>
      )}

      {/* Readings grid */}
      {stage >= 2 && (
        <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="card p-5">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">READINGS</p>
          <div className="grid grid-cols-3 gap-2 mt-3">
            {readings.map((r) => (
              <div key={r.k} className="bg-ivory rounded-2xl py-3 text-center">
                <p className="text-[10px] font-bold tracking-wider text-warmgrey">{r.k}</p>
                <p className="font-display font-bold text-navy text-[16.5px] mt-0.5">{r.v}</p>
              </div>
            ))}
          </div>
          <p className="text-[13.5px] text-ink leading-relaxed mt-4">{VERDICTS[result.grade] || 'No verdict yet — retest in strong sunlight for a grade you can trust.'}</p>
          <p className="text-[13px] text-ink mt-2">{result.fault.text}</p>
          {result.expectedWattsAtCurrentSun != null && (
            <p className="text-[13px] text-ink mt-2">
              Expected in this sunlight{result.sunlight?.percent != null ? ` (${result.sunlight.percent}% sun)` : ''}: ~{Math.round(result.expectedWattsAtCurrentSun)} W
              {result.expectedWattsRange ? ` (${Math.round(result.expectedWattsRange.low)}–${Math.round(result.expectedWattsRange.high)} W)` : ''} · Measured: {Math.round(result.pmax)} W
              {result.sunlight?.warning ? <span className="block text-[12px] text-warmgrey mt-1">{result.sunlight.warning}</span> : null}
            </p>
          )}
          {result.ffBaseline?.below && result.ffBaseline.text && (
            <p className="text-[13px] text-ink mt-2">{result.ffBaseline.text}</p>
          )}
          <p className="text-[12px] text-warmgrey italic mt-3">{HONEST_LINE}</p>
          <p className="text-[11px] text-warmgrey mt-1">{DATASET_ATTRIBUTION}</p>
        </motion.section>
      )}

      {/* Cell Fault X-Ray (feature 22) — the fault hint, drawn */}
      {stage >= 2 && (
        <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="card p-5">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">CELL FAULT X-RAY</p>
          <div className="mt-3.5">
            <CellXRay result={result} />
          </div>
        </motion.section>
      )}

      {/* Sun & Test-Quality Score (feature 16) */}
      {stage >= 2 && (
        <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className="card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">SUN &amp; TEST QUALITY</p>
              <p className="text-[13.5px] text-ink leading-relaxed mt-2 max-w-[230px]">{quality.verdict}</p>
            </div>
            <p className="font-display font-bold text-navy text-[38px] leading-none">
              {quality.score}<span className="text-[17px] text-warmgrey">/100</span>
            </p>
          </div>
          <div className="space-y-3.5 mt-4">
            {quality.factors.map((f) => (
              <div key={f.key}>
                <div className="flex items-baseline justify-between">
                  <p className="text-[12.5px] font-semibold text-ink">{f.label}</p>
                  <p className="text-[12px] font-bold text-navy">{f.score}<span className="text-warmgrey">/{f.max}</span></p>
                </div>
                <div className="h-2.5 bg-ivory rounded-full overflow-hidden mt-1.5">
                  <motion.div
                    className={`h-full rounded-full ${f.key === 'sun' ? 'bg-sky' : f.key === 'temp' ? 'bg-amber-deep' : 'bg-navy'}`}
                    initial={{ width: 0 }}
                    animate={{ width: `${(f.score / f.max) * 100}%` }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                  />
                </div>
                <p className="text-[11.5px] text-warmgrey mt-1">{f.detail}</p>
              </div>
            ))}
          </div>
          <p className="text-[12px] text-warmgrey mt-3.5">This score grades the test conditions, not the panel — it tells you how hard this result can lean on the sun it was measured in.</p>
        </motion.section>
      )}

      {/* Factory Claim vs Real */}
      {stage >= 2 && (
        <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }} className="card p-5 space-y-5">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">FACTORY CLAIM VS REAL</p>
          <ClaimBars title="Power" unit="W" claim={labelW} real={result.correctedPmax} />
          {inputs.labelVoc != null && (
            <ClaimBars title="Open-circuit voltage" unit="V" claim={inputs.labelVoc} real={result.voc} digits={1} />
          )}
          <p className="text-[12px] text-warmgrey">The factory&rsquo;s words on one side, physics on the other. This gap is the whole product.</p>
        </motion.section>
      )}

      {/* Money line */}
      {stage >= 2 && (
        <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24 }} className="card p-5">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">THE MONEY</p>
          {!result.gradable && <p className="text-[13.5px] text-ink mt-2.5">No fair price or savings claimed — this test had too little sun (or a bad sweep) to price the panel honestly.</p>}
          {result.gradable && (<>
          <div className="flex items-end justify-between mt-2.5">
            <div>
              <p className="text-[12px] font-semibold text-ink">Fair price</p>
              <p className="font-display font-bold text-navy text-[30px] leading-none mt-1">{rs(result.fairPrice)}</p>
            </div>
            {inputs.askingRs != null && (
              <div className="text-right">
                <p className="text-[12px] font-semibold text-ink">Seller asks</p>
                <p className="font-display font-bold text-warmgrey text-[20px] leading-none mt-1.5 line-through decoration-bad/60">{rs(inputs.askingRs)}</p>
              </div>
            )}
          </div>
          {result.saved > 0 ? (
            <p className="font-display font-bold text-good text-[17px] mt-3.5">You just saved {rs(result.saved)}.</p>
          ) : inputs.askingRs != null ? (
            <p className="text-[13px] text-ink mt-3.5">The asking price is already at or below fair — no loss on this deal.</p>
          ) : (
            <p className="text-[13px] text-ink mt-3.5">No asking price entered — the fair price above is the most this panel is worth.</p>
          )}
          <p className="text-[12px] text-warmgrey mt-2">At Rs {result.rateRsPerW}/W × {trueW} true watts.</p>
          </>)}
        </motion.section>
      )}

      {/* Future Machine (feature 21) — this panel, years from now */}
      {stage >= 2 && result.gradable && (
        <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.28 }} className="card p-5">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">FUTURE MACHINE</p>
          <div className="mt-3">
            <FutureMachine result={result} inputs={inputs} />
          </div>
        </motion.section>
      )}

      {/* Voice Verdict + PDF report (feature 24) — hear it, or take it on paper */}
      {stage >= 2 && (
        <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="card p-5">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">VOICE VERDICT</p>
          <p className="text-[13px] text-ink leading-relaxed mt-2">
            For the customer who cannot read a graph — the phone says the verdict out loud.
          </p>
          <div className="flex gap-2 mt-3.5">
            {[
              { id: 'en', label: 'English' },
              { id: 'ur', label: 'اردو' },
            ].map((l) => (
              <button
                key={l.id}
                onClick={() => { stopSpeaking(); setSpeaking(false); setVoiceLang(l.id) }}
                aria-pressed={voiceLang === l.id}
                className={`flex-1 py-2.5 rounded-full font-display font-bold text-[13.5px] transition-colors ${
                  voiceLang === l.id ? 'btn-navy' : 'bg-ivory text-navy'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
          <button
            onClick={toggleSpeak}
            disabled={!speechAvailable()}
            className="btn-amber w-full py-3.5 rounded-card shadow-warmSm text-[15px] mt-3 flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {speaking ? <StopIcon size={17} /> : <SpeakerIcon size={18} />}
            {speaking ? 'STOP SPEAKING' : 'HEAR THE VERDICT'}
          </button>
          {!speechAvailable() ? (
            <p className="text-[11.5px] text-warmgrey mt-2.5">This browser has no speech voice — the verdict text is on the screen above.</p>
          ) : voiceLang === 'ur' && !hasUrduVoice ? (
            <p className="text-[11.5px] text-warmgrey mt-2.5">No Urdu voice is installed on this device, so the Urdu words will be read aloud in the default voice.</p>
          ) : voiceLang === 'ur' ? (
            <p className="text-[11.5px] text-warmgrey mt-2.5">An Urdu voice on this device will read the verdict.</p>
          ) : null}

          <div className="border-t border-[#F0E2C4] mt-5 pt-4">
            <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">ONE-PAGE PDF REPORT</p>
            <div className="flex gap-2.5 mt-3">
              <button
                onClick={downloadPdf}
                disabled={pdfBusy}
                className="flex-1 py-3 rounded-card border-2 border-[#F0E2C4] text-navy font-display font-bold text-[14px] flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <PdfIcon size={17} /> {pdfBusy ? 'BUILDING…' : 'Download PDF'}
              </button>
              <button
                onClick={sharePdf}
                disabled={pdfBusy}
                className="flex-1 py-3 rounded-card border-2 border-[#F0E2C4] text-navy font-display font-bold text-[14px] disabled:opacity-60"
              >
                Share PDF
              </button>
            </div>
            {pdfNote && <p className="text-[12.5px] text-ink mt-2.5">{pdfNote}</p>}
          </div>
        </motion.section>
      )}

      {/* Actions */}
      {stage >= 2 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="space-y-2.5">
          <div className="flex gap-2.5">
            <button onClick={() => onOpenPassport?.(data.record, 'result')} className="flex-1 py-3.5 rounded-card btn-amber shadow-warmSm text-[15px]">QR PASSPORT</button>
            <button onClick={() => onNavigate('test')} className="flex-1 py-3.5 rounded-card border-2 border-[#F0E2C4] text-navy font-display font-bold text-[15px]">Test Another</button>
          </div>
          <button onClick={() => onNavigate('history')} className="w-full py-3 rounded-card text-warmgrey font-display font-bold text-[13.5px]">View History</button>
        </motion.div>
      )}

      {/* The PDF report sheet — mounted off-screen, photographed by
          lib/report.js when a PDF is requested. Never display:none:
          html-to-image cannot render what the browser does not lay out. */}
      <div aria-hidden="true" style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
        <div ref={sheetRef}>
          <ReportSheet data={data} />
        </div>
      </div>
    </div>
  )
}
