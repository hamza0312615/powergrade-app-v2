import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import GradeRing from '../components/GradeRing.jsx'
import Panel3D from '../components/Panel3D.jsx'
import AccountSync from '../components/AccountSync.jsx'
import { SunLogo } from '../components/icons.jsx'
import { bundleFromRecord, loadHistory, moneySavedTotal, demoSavedTotal, getStorageError } from '../lib/storage.js'
import { getBoxState, onBoxStateChange, pollBoxSweep } from '../lib/engine.js'
import { useCountUp } from '../lib/hooks.js'
import { useLang } from '../lib/i18n.jsx'

const rs = (n) => `Rs ${Math.round(n).toLocaleString('en-PK')}`

export default function Home({ onNavigate, onOpenPassport, onOpenResult }) {
  const { t } = useLang()
  const [history] = useState(loadHistory)
  const last = history[0]
  const realSaved = moneySavedTotal(history)
  const demoSaved = demoSavedTotal(history)
  const totalSaved = useCountUp(realSaved)
  const storageError = getStorageError()

  // Telemetry: a gently wandering demo feed — until the box has really
  // connected this session (Round 4). Only then does the label change to
  // BOX LIVE and the numbers come from an actual sweep poll. No fake
  // ONLINE states: a failed poll flips the state back via the engine.
  const [tele, setTele] = useState({ v: 38.5, i: 9.1 })
  const [box, setBox] = useState(getBoxState)
  useEffect(() => onBoxStateChange(setBox), [])

  useEffect(() => {
    if (box.status === 'connected') return undefined
    const id = setInterval(() => {
      setTele({
        v: +(38.5 + (Math.random() - 0.5) * 0.5).toFixed(1),
        i: +(9.1 + (Math.random() - 0.5) * 0.22).toFixed(1),
      })
    }, 2000)
    return () => clearInterval(id)
  }, [box.status])

  useEffect(() => {
    if (box.status !== 'connected') return undefined
    let live = true
    pollBoxSweep()
      .then((s) => { if (live) setTele({ v: +s.voc.toFixed(1), i: +s.isc.toFixed(1) }) })
      .catch(() => { /* engine already flipped state to unreachable */ })
    return () => { live = false }
  }, [box.status])

  const timeStr = last
    ? new Date(last.date).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : ''

  return (
    <div className="px-5 pt-6 pb-28 space-y-5">
      {/* Header */}
      <header className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl btn-amber shadow-amberGlow flex items-center justify-center">
            <SunLogo size={24} />
          </div>
          <div>
            <h1 className="font-display font-bold text-navy text-[22px] leading-tight">PowerGrade</h1>
            <p className="text-[12.5px] text-warmgrey leading-tight">{t('Software lies. Physics doesn’t.')}</p>
          </div>
        </div>
        {box.status === 'connected' ? (
          <span className="text-[11px] font-bold text-good bg-[#E7F6EE] px-2.5 py-1 rounded-full mt-1">{t('BOX · LIVE')}</span>
        ) : (
          <span className="text-[11px] font-bold text-amber-text bg-cream px-2.5 py-1 rounded-full mt-1">{t('SIM · 250W')}</span>
        )}
      </header>

      {storageError && (
        <section className="rounded-card border-2 border-amber bg-cream p-4" role="alert">
          <p className="text-[12.5px] font-semibold text-ink">⚠ {storageError}</p>
        </section>
      )}

      {/* Telemetry card */}
      <section className="card relative overflow-hidden p-5">
        <div className="sun-glow absolute -top-16 -right-16 w-56 h-56 pointer-events-none" />
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{t('ARRAY TELEMETRY · 01')}</p>
          {box.status === 'connected' ? (
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-good">
              <span className="w-2 h-2 rounded-full bg-good animate-pulse" /> {t('BOX LIVE')}
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-amber-text">
              <span className="w-2 h-2 rounded-full bg-amber animate-pulse" /> {t('DEMO FEED')}
            </span>
          )}
        </div>
        <p className="font-display font-bold text-navy text-[34px] leading-none mt-3">
          {tele.v.toFixed(1)}V <span className="text-warmgrey font-medium">·</span> {tele.i.toFixed(1)}A
        </p>
        <Panel3D />
        <div className="flex items-center justify-between mt-3">
          <p className="text-[12px] text-warmgrey">{t('Capacitor sweep · ~1 second')}</p>
          <p className="text-[12px] font-semibold text-navy">{t('Full I-V curve, every test')}</p>
        </div>
      </section>

      {/* Primary action */}
      <motion.button
        whileTap={{ scale: 0.97 }}
        onClick={() => onNavigate('test')}
        className="btn-amber w-full py-4 rounded-card shadow-amberGlow text-[17px] tracking-wide"
      >
        {t('TEST A PANEL')}
      </motion.button>

      {/* Money saved */}
      <section className="card p-5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{t('TOTAL MONEY SAVED')}</p>
          <div className="flex gap-1.5">
            <span className="text-[10px] font-bold text-sky bg-sky-pale px-2 py-0.5 rounded-full">{t('SWAP GUARD')}</span>
            <span className="text-[10px] font-bold text-amber-text bg-cream px-2 py-0.5 rounded-full">
              {t('{n} TESTS', { n: String(history.length).padStart(2, '0') })}
            </span>
          </div>
        </div>
        <p className="font-display font-bold text-navy text-[32px] leading-none mt-2.5">{rs(totalSaved)}</p>
        <p className="text-[12px] text-warmgrey mt-2">
          {realSaved > 0
            ? t('Real savings from box tests, verified against seller asking prices.')
            : t('No real savings yet — run a box test. Demo tests never count here.')}
          {demoSaved > 0 && <> {t('Demo examples would have saved')} {rs(demoSaved)} <span className="font-bold text-amber-text">DEMO DATA</span>.</>}
        </p>
      </section>

      {/* Last test log — or the honest empty state (Round 6 polish) */}
      {!last && (
        <section className="card p-5">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{t('LAST TEST')}</p>
          <p className="text-[14px] text-ink leading-relaxed mt-2">
            {t('No tests yet. Run your first sweep and its truth — curve, grade, fair price — will live here.')}
          </p>
        </section>
      )}
      {last && (
        <section className="card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{t('LAST TEST')} {(last.demo || last.source === 'demo') && <span className="text-amber-text bg-cream px-2 py-0.5 rounded-full ml-1">DEMO DATA</span>}</p>
              <h2 className="font-display font-semibold text-navy text-[17px] mt-1">
                {last.brand} {last.labelW}W
              </h2>
              <p className="text-[12px] text-warmgrey">{last.model} · {last.serial}</p>
              <p className="text-[12px] text-warmgrey">{t('Panel DNA')} {last.dna} · {timeStr}</p>
            </div>
            <GradeRing grade={last.grade} health={last.health} />
          </div>
          <div className="grid grid-cols-3 gap-2 mt-4">
            {[
              { k: t('TRUE'), v: `${Math.round(last.correctedPmax)}W` },
              { k: t('HEALTH'), v: `${last.health.toFixed(1)}%`, amber: true },
              { k: t('FAIR PRICE'), v: last.gradable === false ? '—' : rs(last.fairPrice) },
            ].map((t) => (
              <div key={t.k} className="bg-ivory rounded-2xl py-2.5 text-center">
                <p className="text-[10px] font-bold tracking-wider text-warmgrey">{t.k}</p>
                <p className={`font-display font-bold text-[15px] ${t.amber ? 'text-amber-deep' : 'text-navy'}`}>{t.v}</p>
              </div>
            ))}
          </div>
          <p className="text-[13px] text-ink italic mt-3.5">
            &ldquo;{t('Sticker says {label}W. Physics says {trueW}W — really a {cls}W-class panel.', { label: last.labelW, trueW: Math.round(last.correctedPmax), cls: last.wattClass })}&rdquo;
          </p>
          <div className="flex gap-2 mt-4">
            <button onClick={() => onOpenPassport?.(last, 'home')} className="flex-1 py-2.5 rounded-full border-2 border-[#F0E2C4] text-navy text-[13px] font-bold">
              {t('QR Passport')}
            </button>
            <button onClick={() => onOpenResult?.(bundleFromRecord(last))} className="flex-1 py-2.5 rounded-full btn-amber text-[13px] shadow-warmSm">
              {t('View Result')}
            </button>
          </div>
        </section>
      )}

      {/* Optional Google sign-in + cloud sync (invisible until Firebase
          is configured; login is never required) */}
      <AccountSync />
    </div>
  )
}
