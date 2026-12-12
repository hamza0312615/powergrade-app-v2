import React, { useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import QRCode from 'react-qr-code'
import { toPng } from 'html-to-image'
import GradeRing from '../components/GradeRing.jsx'
import DnaPattern from '../components/DnaPattern.jsx'
import IVChart from '../components/IVChart.jsx'
import { SunLogo, ShieldIcon } from '../components/icons.jsx'
import { bundleFromRecord } from '../lib/storage.js'
import { curveFingerprint } from '../lib/physics.js'
import { useLang } from '../lib/i18n.jsx'

// QR System Passport (features 10 + 11): the shareable truth card for one
// tested panel — factory identity, Panel DNA, true watts, health, grade seal,
// fair price — with a real scannable QR of the passport summary, and a
// Share-as-image action (Web Share API → WhatsApp; download fallback).
const rs = (n) => `Rs ${Math.round(n).toLocaleString('en-PK')}`

export function passportPayload(t) {
  const date = new Date(t.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  return [
    'POWERGRADE SYSTEM PASSPORT',
    `Panel: ${t.brand} ${t.model}`,
    `Serial: ${t.serial}`,
    `DNA: ${t.dna}`,
    `Label: ${t.labelW}W → True: ${Math.round(t.correctedPmax)}W (health ${t.health.toFixed(1)}%)`,
    `Grade: ${t.grade} · True class: ${t.wattClass}W`,
    `Fair price: ${rs(t.fairPrice)}`,
    `Tested: ${date}`,
    "Software lies. Physics doesn't.",
  ].join('\n')
}

export default function Passport({ passportRecord: record, passportFrom = 'history', onNavigate, onVerifyPanel }) {
  const { t: tr } = useLang()
  const onBack = () => onNavigate(passportFrom)
  const cardRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const bundle = useMemo(() => (record ? bundleFromRecord(record) : null), [record])
  const fingerprint = useMemo(() => (bundle ? curveFingerprint(bundle.result) : null), [bundle])

  if (!record || !bundle) {
    return (
      <div className="px-5 pt-6 pb-28 space-y-5">
        <h1 className="font-display font-bold text-navy text-[24px]">{tr('QR Passport')}</h1>
        <section className="card p-5">
          <p className="text-[14px] text-ink">{tr('No panel selected. Open any test from History and tap Passport — its shareable truth card appears here.')}</p>
          <button onClick={() => onNavigate('history')} className="btn-amber w-full py-3.5 rounded-card shadow-warmSm text-[15px] mt-4">{tr('GO TO HISTORY')}</button>
        </section>
      </div>
    )
  }

  const t = record
  const payload = passportPayload(t)
  const dateStr = new Date(t.date).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const fileName = `powergrade-passport-${t.dna}.png`

  const renderImage = async () => {
    const node = cardRef.current
    if (!node) throw new Error('Passport card not ready')
    try {
      return await toPng(node, { pixelRatio: 2, cacheBust: true, backgroundColor: '#FFFDF8' })
    } catch {
      // Webfont embedding can fail on some browsers — retry without it.
      return await toPng(node, { pixelRatio: 2, skipFonts: true, backgroundColor: '#FFFDF8' })
    }
  }

  const download = (dataUrl) => {
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = fileName
    a.click()
  }

  const shareImage = async () => {
    if (busy) return
    setBusy(true)
    setNote('')
    try {
      const dataUrl = await renderImage()
      const blob = await (await fetch(dataUrl)).blob()
      const file = new File([blob], fileName, { type: 'image/png' })
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'PowerGrade Passport', text: payload })
        setNote(tr('Shared. The passport image carries the QR — anyone can scan it.'))
      } else {
        download(dataUrl)
        setNote(tr('Image saved to downloads — attach it in WhatsApp to share this passport.'))
      }
    } catch (err) {
      if (err && err.name === 'AbortError') setNote('')
      else setNote(tr('Image export did not work on this browser — a screenshot of the card above shares just as well.'))
    } finally {
      setBusy(false)
    }
  }

  const saveImage = async () => {
    if (busy) return
    setBusy(true)
    setNote('')
    try {
      download(await renderImage())
      setNote(tr('Passport image saved to downloads.'))
    } catch {
      setNote(tr('Image export did not work on this browser — a screenshot of the card above shares just as well.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="px-5 pt-6 pb-36 space-y-5">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button onClick={onBack} aria-label="Back" className="h-11 px-4 rounded-full bg-card shadow-warmSm flex items-center justify-center gap-1 text-navy font-display font-bold text-[14px] shrink-0">‹ {tr('Back')}</button>
          <h1 className="font-display font-bold text-navy text-[22px]">{tr('QR System Passport')}</h1>
        </div>
        <span className="text-[11px] font-bold text-sky bg-sky-pale px-2.5 py-1 rounded-full">DNA {t.dna}</span>
      </header>

      {/* The passport card — this exact node is what Share exports as an image */}
      <motion.section
        ref={cardRef}
        initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
        className="card overflow-hidden"
      >
        {/* Navy band */}
        <div className="panel-graphic relative px-5 py-4 overflow-hidden">
          <div className="panel-cells absolute inset-0 opacity-60" />
          <div className="relative flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl btn-amber flex items-center justify-center">
                <SunLogo size={19} />
              </div>
              <div>
                <p className="font-display font-bold text-white text-[15px] leading-tight tracking-wide">{tr('POWERGRADE PASSPORT')}</p>
                <p className="text-[11px] text-white/75 leading-tight">{tr('Software lies. Physics doesn’t.')}</p>
              </div>
            </div>
            <div className="bg-card rounded-full p-1 shadow-warmSm">
              <GradeRing grade={t.grade} health={t.health} size={62} />
            </div>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Factory identity */}
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{tr('FACTORY IDENTITY')}</p>
            <p className="font-display font-semibold text-navy text-[17px] mt-1">{t.brand} · {t.model}</p>
            <p className="text-[12.5px] text-warmgrey">{tr('Serial')} {t.serial} · {tr('Label')} {t.labelW}W · {tr('Tested')} {dateStr}</p>
          </div>

          {/* Headline numbers */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { k: tr('TRUE POWER'), v: `${Math.round(t.correctedPmax)}W` },
              { k: tr('HEALTH'), v: `${t.health.toFixed(1)}%`, sky: true },
              { k: tr('FAIR PRICE'), v: t.gradable === false ? '—' : rs(t.fairPrice) },
            ].map((s) => (
              <div key={s.k} className="bg-ivory rounded-2xl py-3 text-center">
                <p className="text-[10px] font-bold tracking-wider text-warmgrey">{s.k}</p>
                <p className={`font-display font-bold text-[16.5px] mt-0.5 ${s.sky ? 'text-sky' : 'text-navy'}`}>{s.v}</p>
              </div>
            ))}
          </div>

          {/* Mini curve */}
          <div className="bg-ivory rounded-2xl px-3 pt-2 pb-1">
            <IVChart measured={bundle.result.points} showPmax={false} caption={(t.demo || t.source === 'demo') ? tr('Demo I-V curve — simulated, labelled demo.') : tr("The measured I-V curve — this panel's electrical signature.")} />
          </div>

          {/* DNA + QR row */}
          <div className="flex items-center gap-4">
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-bold tracking-[0.14em] text-sky">{tr('PANEL DNA')}</p>
              <p className="font-display font-bold text-sky text-[19px] mt-0.5">{t.dna}</p>
              <div className="mt-1.5"><DnaPattern samples={fingerprint.samples} /></div>
              <p className="text-[11.5px] text-warmgrey mt-1.5 leading-snug">
                {tr('Curve fingerprint. Retest the panel and Swap Guard checks this DNA (sunlight differences normalised out).')}
              </p>
            </div>
            <div className="shrink-0 bg-white rounded-2xl p-2.5 shadow-warmSm border border-[#F0E2C4]">
              <QRCode value={payload} size={118} bgColor="#FFFFFF" fgColor="#14467C" />
              <p className="text-[9.5px] font-bold tracking-wider text-warmgrey text-center mt-1.5">{tr('SCAN = THE TEST SUMMARY')}</p>
            </div>
          </div>

          <p className="text-[11.5px] text-warmgrey italic">{tr('Electrically invisible cracks can be missed. This is not a lab certificate.')}</p>
        </div>
      </motion.section>

      {/* Actions */}
      <div className="flex gap-2.5">
        <button onClick={shareImage} disabled={busy} className="btn-amber flex-1 py-3.5 rounded-card shadow-warmSm text-[15px] disabled:opacity-60">
          {busy ? tr('PREPARING…') : tr('SHARE PASSPORT')}
        </button>
        <button onClick={saveImage} disabled={busy} className="flex-1 py-3.5 rounded-card border-2 border-[#F0E2C4] text-navy font-display font-bold text-[15px] disabled:opacity-60">
          {tr('Save Image')}
        </button>
      </div>
      {note && <p className="text-[12.5px] text-ink -mt-2">{note}</p>}

      <button
        onClick={() => onVerifyPanel(t)}
        className="w-full py-3.5 rounded-card border-2 border-sky-pale text-sky font-display font-bold text-[15px] flex items-center justify-center gap-2"
      >
        <ShieldIcon size={18} /> {tr('Retest this panel — Swap Guard')}
      </button>
      <p className="text-[12px] text-warmgrey -mt-2">
        {tr('Suspect the seller swapped the panel after the test? Retest it and the DNA verdict says MATCH or DOES NOT MATCH.')}
      </p>
    </div>
  )
}
