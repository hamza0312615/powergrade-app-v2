import React, { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import IVChart from '../components/IVChart.jsx'
import StickerScan from '../components/StickerScan.jsx'
import AiPanelScan from '../components/AiPanelScan.jsx'
import { CameraIcon } from '../components/icons.jsx'
import { analyzeSweep, estimatePanel, CONDITIONS } from '../lib/physics.js'
import { activeSource, connectToBox, disconnectBox, getBoxState, onBoxStateChange, isHttpsPage, HTTPS_BOX_MESSAGE } from '../lib/engine.js'
import { addTest, recordFromResult, getStorageError } from '../lib/storage.js'
import { useLang } from '../lib/i18n.jsx'

const CHIPS = [10, 50, 250, 550]
const num = (s) => {
  const v = parseFloat(s)
  return Number.isFinite(v) ? v : null
}

// Full New Test flow (Round 2): label + identity + the deal, then a giant
// TEST button runs a ~1.2s animated capacitor sweep and hands the finished
// result to the dedicated Result screen.
export default function Test({ onTestComplete }) {
  const { t } = useLang()
  // Prefilled with the spec's worked example so one tap on TEST reproduces it:
  // Jinko 250W, Weak → 187W true, Grade C, fair Rs 17,765, saved Rs 5,985.
  const [wattsText, setWattsText] = useState('250')
  const [iscText, setIscText] = useState('9.1')
  const [vocText, setVocText] = useState('38.5')
  const [brand, setBrand] = useState('Jinko Solar')
  const [model, setModel] = useState('JKM250P-60')
  const [serial, setSerial] = useState('SN-250-88412')
  const [askingText, setAskingText] = useState('23750')
  const [rateText, setRateText] = useState('95')
  const [condition, setCondition] = useState('weak')
  const [scanOpen, setScanOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const aiRef = useRef(null)
  const [box, setBox] = useState(getBoxState)

  useEffect(() => onBoxStateChange(setBox), [])

  const [phase, setPhase] = useState('form') // form | sweeping
  const [drawn, setDrawn] = useState([])
  const [livePt, setLivePt] = useState(null)
  const [totalPts, setTotalPts] = useState(0)
  const scanRef = useRef(null)
  const timers = useRef([])
  const chartRef = useRef(null)

  useEffect(() => () => timers.current.forEach((t) => clearInterval(t) || clearTimeout(t)), [])

  const labelW = num(wattsText)
  const labelIscV = iscText.trim() === '' ? null : num(iscText)
  const labelVocV = vocText.trim() === '' ? null : num(vocText)
  const askingV = askingText.trim() === '' ? null : num(askingText)
  const rateV = num(rateText)
  const errors = []
  if (!(labelW > 0 && labelW <= 2000)) errors.push(t('Enter label watts between 1 and 2000.'))
  if (iscText.trim() !== '' && !(labelIscV > 0)) errors.push(t('Label Isc must be greater than 0.'))
  if (vocText.trim() !== '' && !(labelVocV > 0)) errors.push(t('Label Voc must be greater than 0.'))
  if (askingText.trim() !== '' && !(askingV >= 0)) errors.push(t('Seller asking price cannot be negative.'))
  if (!(rateV > 0)) errors.push(t('Market rate must be greater than 0.'))
  const valid = errors.length === 0

  const pickChip = (w) => {
    const p = estimatePanel(w)
    setWattsText(String(w))
    setIscText(String(p.isc))
    setVocText(String(p.voc))
  }

  const runTest = async () => {
    if (!valid || phase === 'sweeping') return
    const inputs = {
      brand: brand.trim(), model: model.trim(), serial: serial.trim(),
      labelW,
      labelIsc: labelIscV,
      labelVoc: labelVocV,
      condition,
      askingRs: askingV,
      rateRsPerW: rateV,
      seedKey: model.trim() || serial.trim() || `demo-${labelW}`,
    }
    const sweep = await activeSource({
      labelW: inputs.labelW, condition: inputs.condition,
      labelIsc: inputs.labelIsc, seedKey: inputs.seedKey,
    })
    const sourceNote = sweep.source === 'esp32'
      ? t('Live sweep from your ESP32 box.')
      : sweep.fallbackReason
        ? t("The box didn't answer — {reason} This test ran in Demo Mode.", { reason: t(sweep.fallbackReason) })
        : t('Demo Mode sweep — connect the box above to test the real panel.')
    const result = analyzeSweep(sweep, {
      labelW: inputs.labelW, labelIsc: inputs.labelIsc, labelVoc: inputs.labelVoc,
      rateRsPerW: inputs.rateRsPerW, askingRs: inputs.askingRs,
    })

    setPhase('sweeping')
    setTotalPts(sweep.points.length)
    setDrawn([])
    setLivePt(null)
    requestAnimationFrame(() => chartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))

    // Draw the curve point by point over ~1.2s, like the real sweep landing.
    const pts = sweep.points
    let k = 0
    const iv = setInterval(() => {
      k += 1
      const slice = pts.slice(0, k)
      setDrawn(slice)
      setLivePt(slice[slice.length - 1])
      if (k >= pts.length) {
        clearInterval(iv)
        const to = setTimeout(() => {
          const record = recordFromResult({ inputs, result, sweep, source: sweep.source })
          addTest(record)
          const saveErr = getStorageError()
          onTestComplete({ inputs, sweep, result, record, live: true, origin: 'test', sourceNote: saveErr ? `${sourceNote} ⚠ ${saveErr}` : sourceNote })
        }, 250)
        timers.current.push(to)
      }
    }, Math.max(4, Math.round(1200 / Math.max(1, pts.length))))
    timers.current.push(iv)
  }

  const labelCls = 'text-[11px] font-bold tracking-[0.14em] text-warmgrey'
  const sweeping = phase === 'sweeping'

  return (
    <div className="px-5 pt-6 pb-28 space-y-5">
      <header>
        <h1 className="font-display font-bold text-navy text-[24px]">{t('New Test')}</h1>
        <p className="text-[13px] text-warmgrey mt-0.5">{t('Copy the back sticker, clip the panel on, press TEST. One second of physics.')}</p>
        <p className="mt-2 inline-block text-[10.5px] font-bold text-amber-text bg-cream px-2.5 py-1 rounded-full">{t("DEMO EXAMPLE PREFILLED — replace with your panel's sticker")}</p>
      </header>

      {/* Panel label */}
      <section className="card p-5">
        <p className={labelCls}>{t('LABEL WATTS')}</p>
        <div className="flex flex-wrap gap-2 mt-3">
          {CHIPS.map((w) => (
            <button
              key={w}
              onClick={() => pickChip(w)}
              className={`px-4 py-2.5 rounded-full font-display font-bold text-[14px] ${
                labelW === w ? 'btn-amber shadow-warmSm' : 'bg-ivory text-navy'
              }`}
            >
              {w}W
            </button>
          ))}
          <span className="px-4 py-2.5 rounded-full bg-ivory text-warmgrey text-[13px] font-semibold self-center">{t('or type any size ↓')}</span>
        </div>
        <div className="flex items-end gap-2 mt-4">
          <input
            className="field font-display text-[26px] py-2.5"
            inputMode="decimal" value={wattsText} onChange={(e) => setWattsText(e.target.value)}
            aria-label="Label watts"
          />
          <span className="font-display font-bold text-navy text-[20px] pb-3">W</span>
        </div>
        <div className="grid grid-cols-2 gap-3 mt-4">
          <div>
            <p className={labelCls}>{t('LABEL ISC (A)')}</p>
            <input className="field mt-2" inputMode="decimal" value={iscText} onChange={(e) => setIscText(e.target.value)} placeholder={t('e.g. 9.1')} aria-label="Label Isc in amps" />
          </div>
          <div>
            <p className={labelCls}>{t('LABEL VOC (V)')}</p>
            <input className="field mt-2" inputMode="decimal" value={vocText} onChange={(e) => setVocText(e.target.value)} placeholder={t('e.g. 38.5')} aria-label="Label Voc in volts" />
          </div>
        </div>
        <p className="text-[12px] text-warmgrey mt-3">{t('Label Isc powers the sunlight correction — with it, health % is the panel’s honest number, not the weather’s.')}</p>
      </section>

      {/* Panel identity */}
      <section className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={labelCls}>{t('PANEL IDENTITY — FROM THE BACK STICKER')}</p>
          <button
            onClick={() => { setScanOpen((v) => !v); setTimeout(() => scanRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80) }}
            className="shrink-0 px-3.5 py-2.5 rounded-full bg-sky-pale text-sky text-[12px] font-bold flex items-center gap-1.5"
          >
            <CameraIcon size={14} /> {t('Scan sticker')}
          </button>
          <button
            onClick={() => { setAiOpen((v) => !v); setTimeout(() => aiRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80) }}
            className="shrink-0 px-3.5 py-2.5 rounded-full btn-amber text-[12px] font-bold flex items-center gap-1.5"
          >
            <CameraIcon size={14} /> {t('Scan Panel with AI')}
          </button>
        </div>
        <div className="space-y-3 mt-3">
          <input className="field" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder={t('Brand / factory — e.g. Jinko Solar')} aria-label="Brand or factory" />
          <div className="grid grid-cols-2 gap-3">
            <input className="field" value={model} onChange={(e) => setModel(e.target.value)} placeholder={t('Model')} aria-label="Model" />
            <input className="field" value={serial} onChange={(e) => setSerial(e.target.value)} placeholder={t('Serial number')} aria-label="Serial number" />
          </div>
        </div>
        <p className="text-[12px] text-warmgrey mt-3">{t('Saved with the test and printed on the QR Passport — this panel, not just any panel.')}</p>
      </section>

      {scanOpen && (
        <div ref={scanRef} className="scroll-mt-4">
        <StickerScan
          onClose={() => setScanOpen(false)}
          onApply={(f) => {
            if (f.brand) setBrand(f.brand)
            if (f.model) setModel(f.model)
            if (f.serial) setSerial(f.serial)
            if (f.labelW != null) setWattsText(String(f.labelW))
            if (f.labelVoc != null) setVocText(String(f.labelVoc))
            if (f.labelIsc != null) setIscText(String(f.labelIsc))
            setScanOpen(false)
          }}
        />
        </div>
      )}

      {aiOpen && (
        <div ref={aiRef} className="scroll-mt-4">
          <AiPanelScan
            onClose={() => setAiOpen(false)}
            onApplyLabel={(r) => {
              if (r.brand) setBrand(r.brand)
              if (r.model) setModel(r.model)
              if (r.watts != null) setWattsText(String(r.watts))
              if (r.voc != null) setVocText(String(r.voc))
              if (r.isc != null) setIscText(String(r.isc))
            }}
          />
        </div>
      )}

      {/* The deal */}
      <section className="card p-5">
        <p className={labelCls}>{t('THE DEAL')}</p>
        <div className="grid grid-cols-2 gap-3 mt-3">
          <div>
            <p className="text-[12px] font-semibold text-ink">{t('Seller asks (Rs)')}</p>
            <input className="field mt-1.5" inputMode="numeric" value={askingText} onChange={(e) => setAskingText(e.target.value)} placeholder={t('Optional')} aria-label="Seller asking price in rupees" />
          </div>
          <div>
            <p className="text-[12px] font-semibold text-ink">{t('Market rate (Rs/W)')}</p>
            <input className="field mt-1.5" inputMode="decimal" value={rateText} onChange={(e) => setRateText(e.target.value)} aria-label="Market rate in rupees per watt" />
          </div>
        </div>
        <p className="text-[12px] text-warmgrey mt-3">{t('Fair price = true watts × rate. If the seller asks more, the Result shows exactly what you saved by knowing.')}</p>
      </section>

      {/* Tester box connection (Round 4) */}
      <section className="card p-5">
        <div className="flex items-center justify-between gap-2">
          <p className={labelCls}>{t('TESTER BOX (ESP32)')}</p>
          <span className={`flex items-center gap-1.5 text-[11px] font-bold ${
            box.status === 'connected' ? 'text-good' : box.status === 'unreachable' ? 'text-bad' : 'text-amber-text'
          }`}>
            <span className={`w-2 h-2 rounded-full ${
              box.status === 'connected' ? 'bg-good' : box.status === 'unreachable' ? 'bg-bad' : 'bg-amber'
            } animate-pulse`} />
            {box.status === 'connected' ? t('BOX CONNECTED')
              : box.status === 'checking' ? t('LOOKING FOR BOX…')
              : box.status === 'unreachable' ? t('BOX UNREACHABLE') : t('DEMO MODE')}
          </span>
        </div>
        {isHttpsPage() && box.status !== 'connected' && (
          <p className="text-[12.5px] font-semibold text-amber-text bg-cream rounded-2xl px-3.5 py-2.5 mt-2.5">{t(HTTPS_BOX_MESSAGE)}</p>
        )}
        <p className="text-[12.5px] text-ink mt-2.5 leading-relaxed">
          {box.status === 'connected'
            ? t('Connected — the next TEST sweeps the real panel on the box. No simulation.')
            : box.status === 'checking'
              ? t('Asking the box for a sweep at 192.168.4.1…')
              : box.status === 'unreachable'
                ? `${t(box.reason)} ${t('Tests keep working in Demo Mode below.')}`
                : t("No box connected. Join the box's Wi-Fi, then connect — or just test in Demo Mode.")}
        </p>
        {box.status === 'connected' && box.qualityWarning && (
          <p className="text-[12.5px] font-semibold text-amber-text bg-cream rounded-2xl px-3.5 py-2.5 mt-2.5" role="alert">⚠ {t(box.qualityWarning)}</p>
        )}
        {box.status === 'connected' ? (
          <button onClick={() => disconnectBox()} className="mt-3 px-4 py-2.5 rounded-full border-2 border-[#F0E2C4] text-navy text-[13px] font-bold">
            {t('Disconnect — back to Demo Mode')}
          </button>
        ) : (
          <button
            onClick={() => connectToBox()}
            disabled={box.status === 'checking'}
            className="mt-3 px-4 py-2.5 rounded-full btn-navy text-[13px] font-bold disabled:opacity-60"
          >
            {box.status === 'checking' ? t('Connecting…') : t('Connect to box')}
          </button>
        )}
      </section>

      {/* Demo condition */}
      <section className="card p-5">
        <p className={labelCls}>{box.status === 'connected' ? t('PANEL CONDITION') : t('CONDITION (DEMO MODE)')}</p>
        {box.status === 'connected' ? (
          <p className="text-[12.5px] text-ink mt-2.5 leading-relaxed">
            {t('The box is connected, so the panel decides its own condition — there is nothing to simulate. The sweep below comes from the panel itself.')}
          </p>
        ) : (
          <>
            <div className="flex gap-2 mt-3">
              {Object.entries(CONDITIONS).map(([key, c]) => (
                <button
                  key={key}
                  onClick={() => setCondition(key)}
                  className={`flex-1 py-2.5 rounded-full text-[13px] font-bold ${
                    condition === key ? 'btn-navy' : 'bg-ivory text-navy'
                  }`}
                >
                  {t(c.label)}
                </button>
              ))}
            </div>
            <p className="text-[12px] text-warmgrey mt-3">{t('Demo Mode simulates the panel. With the real box connected, the sweep comes from the panel itself — same screen, same maths.')}</p>
          </>
        )}
      </section>

      {/* Giant TEST */}
      <motion.button
        whileTap={{ scale: sweeping ? 1 : 0.97 }}
        onClick={runTest}
        disabled={!valid || sweeping}
        className="btn-amber w-full py-5 rounded-card shadow-amberGlow text-[19px] tracking-wide disabled:opacity-60 flex items-center justify-center gap-2"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="#14467C" aria-hidden="true"><path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2z" /></svg>
        {sweeping ? t('SWEEPING…') : t('TEST PANEL')}
      </motion.button>
      {!valid && <p className="text-[12.5px] text-bad font-semibold -mt-2">{errors[0]}</p>}

      {/* Live sweep */}
      {sweeping && (
        <motion.section ref={chartRef} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="card p-5">
          <div className="flex items-center justify-between">
            <p className={labelCls}>{t('CAPACITOR SWEEP — LIVE')}</p>
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-amber-text">
              <span className="w-2 h-2 rounded-full bg-amber animate-pulse" /> {drawn.length}/{totalPts} {t('POINTS')}
            </span>
          </div>
          <div className="mt-3">
            {drawn.length >= 2 ? (
              <IVChart measured={drawn} showPmax={false} />
            ) : (
              <div className="h-40 flex items-center justify-center text-warmgrey text-[13px] font-semibold">{t('Charging the capacitor bank…')}</div>
            )}
          </div>
          {livePt && (
            <p className="font-display font-bold text-navy text-[19px] mt-1">
              {livePt.v.toFixed(1)}V · {livePt.i.toFixed(2)}A · {(livePt.v * livePt.i).toFixed(0)}W
            </p>
          )}
          <div className="h-1.5 bg-ivory rounded-full mt-3 overflow-hidden">
            <div className="h-full btn-amber rounded-full transition-all duration-100" style={{ width: `${totalPts ? Math.min(100, (drawn.length / totalPts) * 100) : 0}%` }} />
          </div>
        </motion.section>
      )}
    </div>
  )
}
