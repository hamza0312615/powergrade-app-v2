import React, { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import GradeRing from '../components/GradeRing.jsx'
import DnaPattern from '../components/DnaPattern.jsx'
import IVChart from '../components/IVChart.jsx'
import {
  addTest, bundleFromRecord, createSystem, deleteSystem, deleteTest,
  loadHistory, loadSystems, recordFromResult, getStorageError,
} from '../lib/storage.js'
import {
  analyzeSweep, compareFingerprints, curveFingerprint, duelVerdict,
  retestDelta, systemAnalysis, CONDITIONS,
} from '../lib/physics.js'
import { activeSource, getBoxState, onBoxStateChange } from '../lib/engine.js'
import { SunIcon, SwordsIcon, TrophyIcon, ScaleIcon, ShieldIcon, SparkleIcon } from '../components/icons.jsx'
import { useLang } from '../lib/i18n.jsx'

// History (feature 12) + Panel DNA Swap Guard verify flow (feature 20).
// Every record's curve regenerates deterministically from its seed, so a
// record reopens as the identical full Result, and its DNA fingerprint can
// be recomputed exactly for a retest comparison.

const fmtVal = (c, v) => (v == null ? '—' : `${v.toFixed(c.digits)}${c.unit}`)

function SwapGuard({ record, onBack, onOpenResult }) {
  const { t: tr } = useLang()
  const savedBundle = useMemo(() => bundleFromRecord(record), [record])
  const savedFp = useMemo(() => curveFingerprint(savedBundle.result), [savedBundle])
  const [condition, setCondition] = useState(record.condition)
  const [phase, setPhase] = useState('ready') // ready | running | done
  const [verdict, setVerdict] = useState(null) // { comparison, bundle }
  const [box, setBox] = useState(getBoxState)
  useEffect(() => onBoxStateChange(setBox), [])

  const runRetest = async () => {
    if (phase === 'running') return
    setPhase('running')
    const inputs = { ...savedBundle.inputs, condition }
    const sweep = await activeSource({
      labelW: inputs.labelW, condition, labelIsc: inputs.labelIsc, seedKey: inputs.seedKey,
    })
    const result = analyzeSweep(sweep, {
      labelW: inputs.labelW, labelIsc: inputs.labelIsc, labelVoc: inputs.labelVoc,
      rateRsPerW: inputs.rateRsPerW, askingRs: inputs.askingRs,
    })
    // A short beat so the retest feels like a sweep, not an instant lookup.
    setTimeout(() => {
      const freshFp = curveFingerprint(result)
      const comparison = compareFingerprints(savedFp, freshFp)
      const transient = recordFromResult({ inputs, result, sweep, source: sweep.source })
      setVerdict({ comparison, bundle: { inputs, sweep, result, record: transient } })
      setPhase('done')
    }, 650)
  }

  const match = verdict?.comparison.match

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-2.5">
        <button onClick={onBack} aria-label="Back to History" className="h-11 px-4 rounded-full bg-card shadow-warmSm flex items-center justify-center gap-1 text-navy font-display font-bold text-[14px] shrink-0">‹ {tr('Back')}</button>
        <div>
          <h2 className="font-display font-bold text-navy text-[20px] leading-tight">{tr('Swap Guard')}</h2>
          <p className="text-[12px] text-warmgrey">{tr('Panel DNA verification')}</p>
        </div>
      </header>

      <section className="card p-5">
        <p className="text-[11px] font-bold tracking-[0.14em] text-sky">{tr('SAVED PANEL DNA')}</p>
        <p className="font-display font-semibold text-navy text-[16px] mt-1.5">{record.brand} · {record.model}</p>
        <p className="text-[12.5px] text-warmgrey">Serial {record.serial} · Tested {new Date(record.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</p>
        <div className="flex items-end justify-between mt-3">
          <p className="font-display font-bold text-sky text-[22px]">{record.dna}</p>
          <DnaPattern samples={savedFp.samples} height={38} />
        </div>
        <div className="grid grid-cols-4 gap-2 mt-4">
          {[
            { k: 'VOC', v: `${savedFp.voc.toFixed(1)}V` },
            { k: 'ISC', v: `${savedFp.isc.toFixed(2)}A` },
            { k: 'PMAX', v: `${savedFp.pmax.toFixed(0)}W` },
            { k: 'FF', v: savedFp.ff.toFixed(2) },
          ].map((s) => (
            <div key={s.k} className="bg-sky-pale rounded-2xl py-2.5 text-center">
              <p className="text-[9.5px] font-bold tracking-wider text-sky">{s.k}</p>
              <p className="font-display font-bold text-navy text-[14.5px] mt-0.5">{s.v}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{tr('RETEST THIS PANEL NOW')}</p>
        <p className="text-[13px] text-ink mt-2 leading-relaxed">
          Clip the panel in front of you onto the tester and run a fresh sweep. If it is the same physical
          panel, its curve DNA lands inside tolerance on every check. Sunlight differences are normalised out; a swapped panel still cannot fake its curve shape.
        </p>
        {box.status === 'connected' ? (
          <p className="text-[12.5px] text-ink mt-4">{tr('Box connected — the retest sweep comes from the real panel. Different sunlight is handled: identity is checked on sun-stable values.')}</p>
        ) : (<>
        <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey mt-4">{tr('CONDITION (DEMO MODE)')}</p>
        <div className="flex gap-2 mt-2">
          {Object.entries(CONDITIONS).map(([key, c]) => (
            <button
              key={key}
              onClick={() => { setCondition(key); setPhase('ready'); setVerdict(null) }}
              className={`flex-1 py-2.5 rounded-full text-[13px] font-bold ${condition === key ? 'btn-navy' : 'bg-ivory text-navy'}`}
            >
              {t(c.label)}
            </button>
          ))}
        </div>
        </>)}
        <button
          onClick={runRetest} disabled={phase === 'running'}
          className="btn-amber w-full py-4 rounded-card shadow-warmSm text-[16px] mt-4 disabled:opacity-60"
        >
          {phase === 'running' ? tr('SWEEPING…') : tr('RUN RETEST & COMPARE DNA')}
        </button>
        <p className="text-[12px] text-warmgrey mt-3">{tr('In Demo Mode the same condition stands for the same panel. A weaker or different panel — pick its real condition — fails the DNA.')}</p>
      </section>

      <AnimatePresence>
        {phase === 'done' && verdict && (
          <motion.section
            initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            className={`rounded-card border-2 p-5 ${match ? 'bg-[#EAF6EF] border-good' : 'bg-[#FDECEA] border-bad'}`}
            role="alert"
          >
            <p className={`font-display font-bold text-[19px] leading-snug ${match ? 'text-good' : 'text-bad'}`}>
              {match ? tr('✓ DNA MATCH — this is the same panel you tested.') : tr('✗ DNA DOES NOT MATCH — this is a different panel.')}
            </p>
            <p className="text-[13px] text-ink mt-1.5">
              {match
                ? tr('Every fingerprint check landed inside tolerance. The panel in front of you is the one on the passport.')
                : tr('At least one fingerprint check fell outside tolerance. Do not accept this panel as the tested one — show this screen to the seller.')}
            </p>
            {verdict.comparison.sunWarning && (
              <p className="text-[12.5px] font-semibold text-amber-text bg-cream rounded-2xl px-3.5 py-2.5 mt-3">{verdict.comparison.sunWarning}</p>
            )}
            <div className="mt-4 space-y-1.5">
              {verdict.comparison.checks.map((c) => (
                <div key={c.key} className="flex items-center gap-2 bg-white/70 rounded-xl px-3 py-2">
                  <span className={`font-bold ${c.ok ? 'text-good' : 'text-bad'}`}>{c.ok ? '✓' : '✗'}</span>
                  <span className="flex-1 text-[12.5px] font-semibold text-ink">{t(c.label)}</span>
                  {c.key === 'curve' ? (
                    <span className="text-[12px] text-warmgrey">max drift {(c.maxSampleDev * 100).toFixed(1)}% of Isc</span>
                  ) : (
                    <span className="text-[12px] text-warmgrey">{fmtVal(c, c.saved)} → {fmtVal(c, c.fresh)}</span>
                  )}
                </div>
              ))}
            </div>
            <button onClick={() => onOpenResult(verdict.bundle)} className="mt-4 px-4 py-2.5 rounded-full bg-white text-navy font-display font-bold text-[13.5px] shadow-warmSm">
              View full retest result
            </button>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Systems + Weakest Panel Finder (feature 17, spec §8d.3): group saved
// tests into a named rooftop system; the system view ranks its panels,
// prices the mismatch, and points at the one panel to fix first. All maths
// is physics.systemAnalysis — this component only presents it.
// ---------------------------------------------------------------------------

function SubHeader({ title, sub, onBack }) {
  const { t: tr } = useLang()
  return (
    <header className="flex items-center gap-2.5">
      <button onClick={onBack} aria-label="Back to History" className="h-11 px-4 rounded-full bg-card shadow-warmSm flex items-center justify-center gap-1 text-navy font-display font-bold text-[14px] shrink-0">‹ {tr('Back')}</button>
      <div>
        <h2 className="font-display font-bold text-navy text-[20px] leading-tight">{t(title)}</h2>
        <p className="text-[12px] text-warmgrey">{t(sub)}</p>
      </div>
    </header>
  )
}

function SystemsView({ history, onBack }) {
  const { t: tr } = useLang()
  const [systems, setSystems] = useState(loadSystems)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [picked, setPicked] = useState([])
  const [detailId, setDetailId] = useState(null)
  const [confirmId, setConfirmId] = useState(null)

  const resolve = (sys) => sys.recordIds.map((id) => history.find((t) => t.id === id)).filter(Boolean)

  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  const create = () => {
    if (picked.length < 2) return
    const sys = createSystem(name, picked)
    setSystems(loadSystems())
    setCreating(false)
    setName('')
    setPicked([])
    setDetailId(sys.id)
  }

  const remove = (id) => {
    setSystems(deleteSystem(id))
    setConfirmId(null)
    if (detailId === id) setDetailId(null)
  }

  const detail = systems.find((s) => s.id === detailId)

  if (detail) {
    const records = resolve(detail)
    const a = systemAnalysis(records)
    return (
      <div className="space-y-5">
        <SubHeader title={detail.name} sub={tr('{n} panels · one rooftop system', { n: a.count })} onBack={() => setDetailId(null)} />

        {a.count < 2 ? (
          <section className="card p-5">
            <p className="text-[14px] text-ink">{tr('This system has fewer than two panels left — some of its tests were deleted from History. Delete the system or rebuild it with fresh tests.')}</p>
          </section>
        ) : (
          <>
            <section className="rounded-card border-2 border-bad bg-[#FDECEA] p-5">
              <p className="text-[11px] font-bold tracking-[0.14em] text-bad">{tr('FIX THIS ONE FIRST')}</p>
              <p className="font-display font-bold text-navy text-[19px] leading-snug mt-1.5">
                Panel #{a.weakest.position} — {a.weakest.record.brand} {a.weakest.record.model}
              </p>
              <p className="text-[13px] text-ink mt-1">
                Health {a.weakest.health.toFixed(1)}% · True {Math.round(a.weakest.correctedPmax)}W of {a.weakest.record.labelW}W · Grade {a.weakest.record.grade}
              </p>
              <p className="text-[13.5px] text-ink leading-relaxed mt-2.5">
                The weakest panel is costing this system about <span className="font-display font-bold text-bad">{a.lossPct.toFixed(0)}% of its power</span> — in a series string, every panel is dragged toward the weakest one.
              </p>
            </section>

            <section className="card p-5">
              <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{tr('THE STRING MATHS')}</p>
              <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                <div className="bg-ivory rounded-2xl py-3">
                  <p className="text-[10px] font-bold tracking-wider text-warmgrey">{tr('AVG HEALTH')}</p>
                  <p className="font-display font-bold text-navy text-[16.5px] mt-0.5">{a.avgHealth.toFixed(1)}%</p>
                </div>
                <div className="bg-ivory rounded-2xl py-3">
                  <p className="text-[10px] font-bold tracking-wider text-warmgrey">{tr('ONE BY ONE')}</p>
                  <p className="font-display font-bold text-navy text-[16.5px] mt-0.5">{Math.round(a.sumPmax)}W</p>
                </div>
                <div className="bg-ivory rounded-2xl py-3">
                  <p className="text-[10px] font-bold tracking-wider text-warmgrey">{tr('IN A STRING')}</p>
                  <p className="font-display font-bold text-bad text-[16.5px] mt-0.5">≈{Math.round(a.stringPmax)}W</p>
                </div>
              </div>
              <p className="text-[12.5px] text-warmgrey mt-3">Tested one by one the panels sum to {Math.round(a.sumPmax)}W. Wired in series, the string runs at its weakest panel — about {Math.round(a.stringLossW)}W left on the roof.</p>
            </section>

            <section className="card p-5">
              <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{tr('PANELS, BEST TO WEAKEST')}</p>
              <div className="space-y-3 mt-3.5">
                {a.ranked.map((p) => (
                  <div key={p.record.id} className={`rounded-2xl px-3.5 py-3 ${p.position === a.weakest.position ? 'bg-[#FDECEA]' : 'bg-ivory'}`}>
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[13px] font-bold text-navy truncate">
                        Panel #{p.position} · {p.record.brand} {p.record.model}
                        {p.position === a.weakest.position && <span className="text-bad"> {tr('· WEAKEST')}</span>}
                      </p>
                      <p className="font-display font-bold text-navy text-[14px] whitespace-nowrap">{p.health.toFixed(1)}%</p>
                    </div>
                    <div className="h-2.5 bg-white/70 rounded-full overflow-hidden mt-2">
                      <div
                        className={`h-full rounded-full ${p.position === a.weakest.position ? 'bg-bad' : 'bg-amber-deep'}`}
                        style={{ width: `${Math.min(100, p.health)}%` }}
                      />
                    </div>
                    <p className="text-[11.5px] text-warmgrey mt-1.5">True {Math.round(p.correctedPmax)}W · Grade {p.record.grade} · DNA {p.record.dna}</p>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {confirmId === detail.id ? (
          <div className="flex items-center gap-2 bg-[#FDECEA] rounded-2xl px-3.5 py-2.5">
            <p className="flex-1 text-[12.5px] font-semibold text-ink">{tr('Delete this system? Its tests stay in History.')}</p>
            <button onClick={() => remove(detail.id)} className="px-3.5 py-2.5 rounded-full btn-bad text-[12.5px] font-bold">{tr('Delete')}</button>
            <button onClick={() => setConfirmId(null)} className="px-3.5 py-2.5 rounded-full bg-white text-navy text-[12.5px] font-bold">{tr('Keep')}</button>
          </div>
        ) : (
          <button onClick={() => setConfirmId(detail.id)} className="w-full py-2.5 text-bad font-display font-bold text-[13.5px]">{tr('Delete this system')}</button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <SubHeader title="Systems" sub="Rooftop groups + Weakest Panel Finder" onBack={onBack} />

      {systems.length === 0 && !creating && (
        <section className="card p-5">
          <p className="text-[14px] text-ink leading-relaxed">{tr('No systems yet. Tap “+ GROUP TESTS INTO A SYSTEM” below, name the rooftop, tick 2 or more saved tests, and PowerGrade ranks them — naming the one panel dragging the whole string down.')}</p>
        </section>
      )}

      {systems.map((s) => {
        const records = resolve(s)
        const a = systemAnalysis(records)
        return (
          <button key={s.id} onClick={() => setDetailId(s.id)} className="card p-5 w-full text-left">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display font-semibold text-navy text-[15.5px] truncate flex items-center gap-1.5"><SunIcon size={15} className="text-amber-text shrink-0" /> {s.name}</p>
              <span className="text-[11px] font-bold text-warmgrey whitespace-nowrap">{a.count} PANELS</span>
            </div>
            {a.count >= 2 ? (
              <p className="text-[12.5px] text-warmgrey mt-1">
                Avg health {a.avgHealth.toFixed(1)}% · Weakest: Panel #{a.weakest.position} at {a.weakest.health.toFixed(1)}% · costing ≈{a.lossPct.toFixed(0)}%
              </p>
            ) : (
              <p className="text-[12.5px] text-warmgrey mt-1">{tr('Too few panels left to rank — some tests were deleted.')}</p>
            )}
          </button>
        )
      })}

      {creating ? (
        <section className="card p-5">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{tr('NEW SYSTEM')}</p>
          <input className="field mt-3" value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Name it — e.g. Ahmed's Rooftop")} aria-label="System name" />
          <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey mt-4">{tr('ITS PANELS — PICK 2 OR MORE TESTS')}</p>
          <div className="space-y-2 mt-2.5">
            {history.map((t) => {
              const on = picked.includes(t.id)
              return (
                <button
                  key={t.id}
                  onClick={() => toggle(t.id)}
                  className={`w-full flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left ${on ? 'btn-navy' : 'bg-ivory text-navy'}`}
                >
                  <span className={`w-6 h-6 shrink-0 rounded-md border-2 flex items-center justify-center text-[13px] font-bold ${on ? 'bg-amber text-navy border-amber' : 'bg-white text-transparent border-[#C9B48A]'}`}>✓</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] font-bold truncate">{t.brand} · {t.model}</span>
                    <span className={`block text-[11.5px] ${on ? 'text-[#CFE6F5]' : 'text-warmgrey'}`}>{on ? `${tr('Will be Panel #{n}', { n: picked.indexOf(t.id) + 1 })} · ` : ''}Health {t.health.toFixed(1)}% · {new Date(t.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                  </span>
                </button>
              )
            })}
          </div>
          <div className="flex gap-2 mt-4">
            <button onClick={create} disabled={picked.length < 2} className="btn-amber flex-1 py-3 rounded-full text-[14px] shadow-warmSm disabled:opacity-50">
              {tr('CREATE SYSTEM ({n} PICKED)', { n: picked.length })}
            </button>
            <button onClick={() => { setCreating(false); setPicked([]) }} className="px-4 py-3 rounded-full text-warmgrey font-display font-bold text-[13.5px]">{tr('Cancel')}</button>
          </div>
        </section>
      ) : (
        <button onClick={() => setCreating(true)} disabled={history.length < 2} className="btn-amber w-full py-3.5 rounded-card shadow-warmSm text-[15px] disabled:opacity-50">
          {tr('+ GROUP TESTS INTO A SYSTEM')}
        </button>
      )}
      {history.length < 2 && <p className="text-[12.5px] text-warmgrey">{tr('A system needs at least two saved tests — run one more sweep first.')}</p>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Clean & Retest (feature 18): test a panel, wash it, test it again — the
// difference between the two sunlight-corrected results is the dirt tax,
// stated in watts. The retest analyses with no asking price: it is the
// same panel, not a new negotiation, so it never double-counts savings.
// ---------------------------------------------------------------------------

function CleanRetest({ record, onBack, onOpenResult, onSaved }) {
  const { t: tr } = useLang()
  const savedBundle = useMemo(() => bundleFromRecord(record), [record])
  const [condition, setCondition] = useState(record.condition)
  const [phase, setPhase] = useState('ready') // ready | running | done
  const [fresh, setFresh] = useState(null) // { bundle, delta }
  const [savedRetest, setSavedRetest] = useState(false)

  const runRetest = async () => {
    if (phase === 'running') return
    setPhase('running')
    const inputs = { ...savedBundle.inputs, condition, askingRs: null }
    const sweep = await activeSource({
      labelW: inputs.labelW, condition, labelIsc: inputs.labelIsc, seedKey: inputs.seedKey,
    })
    const result = analyzeSweep(sweep, {
      labelW: inputs.labelW, labelIsc: inputs.labelIsc, labelVoc: inputs.labelVoc,
      rateRsPerW: inputs.rateRsPerW, askingRs: null,
    })
    setTimeout(() => {
      setFresh({ bundle: { inputs, sweep, result, record: null }, delta: retestDelta(savedBundle.result.correctedPmax, result.correctedPmax) })
      setPhase('done')
    }, 650)
  }

  const saveRetest = () => {
    if (!fresh || savedRetest) return
    const rec = { ...recordFromResult({ inputs: fresh.bundle.inputs, result: fresh.bundle.result, sweep: fresh.bundle.sweep, source: fresh.bundle.sweep?.source }), retestOf: record.id }
    addTest(rec)
    setSavedRetest(true)
    onSaved?.()
  }

  const before = savedBundle.result
  const after = fresh?.bundle.result
  const maxW = after ? Math.max(before.correctedPmax, after.correctedPmax) : 1
  const d = fresh?.delta.deltaW ?? 0

  return (
    <div className="space-y-5">
      <SubHeader title="Clean & {tr('Retest')}" sub="What a wash is worth, in watts" onBack={onBack} />

      <section className="card p-5">
        <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{tr('THE PANEL')}</p>
        <p className="font-display font-semibold text-navy text-[16px] mt-1.5">{record.brand} · {record.model}</p>
        <p className="text-[12.5px] text-warmgrey">Serial {record.serial} · Tested {new Date(record.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} at {Math.round(before.correctedPmax)} true watts ({before.health.toFixed(1)}% health, Grade {before.grade})</p>
        <p className="text-[13px] text-ink mt-3 leading-relaxed">
          The ritual: note the reading, wash the panel properly, let it dry, clip it back on and retest.
          Whatever the second sweep wins back was never damage — it was dirt.
        </p>
      </section>

      <section className="card p-5">
        <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{tr('AFTER CLEANING — RUN THE RETEST')}</p>
        <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey mt-4">{tr('CONDITION NOW (DEMO MODE)')}</p>
        <div className="flex gap-2 mt-2">
          {Object.entries(CONDITIONS).map(([key, c]) => (
            <button
              key={key}
              onClick={() => { setCondition(key); setPhase('ready'); setFresh(null); setSavedRetest(false) }}
              className={`flex-1 py-2.5 rounded-full text-[13px] font-bold ${condition === key ? 'btn-navy' : 'bg-ivory text-navy'}`}
            >
              {t(c.label)}
            </button>
          ))}
        </div>
        <button
          onClick={runRetest} disabled={phase === 'running'}
          className="btn-amber w-full py-4 rounded-card shadow-warmSm text-[16px] mt-4 disabled:opacity-60"
        >
          {phase === 'running' ? tr('SWEEPING…') : tr('RUN CLEAN RETEST')}
        </button>
        <p className="text-[12px] text-warmgrey mt-3">{tr('Both readings are sunlight-corrected the same way, so the difference is the cleaning — not the weather changing its mind.')}</p>
      </section>

      <AnimatePresence>
        {phase === 'done' && fresh && after && (
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="card p-5">
            <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{tr('BEFORE / AFTER')}</p>
            <div className="space-y-3 mt-3.5">
              {[
                { label: tr('BEFORE WASH'), w: before.correctedPmax, cls: 'bg-warmgrey' },
                { label: tr('AFTER WASH'), w: after.correctedPmax, cls: 'bg-amber-deep' },
              ].map((row) => (
                <div key={t(row.label)} className="flex items-center gap-2">
                  <span className="w-[86px] text-[10.5px] font-bold tracking-wide text-warmgrey">{t(row.label)}</span>
                  <div className="flex-1 h-3.5 bg-ivory rounded-full overflow-hidden">
                    <motion.div className={`h-full rounded-full ${row.cls}`} initial={{ width: 0 }} animate={{ width: `${(row.w / maxW) * 100}%` }} transition={{ duration: 0.7, ease: 'easeOut' }} />
                  </div>
                  <span className="w-16 text-right font-display font-bold text-navy text-[13px]">{Math.round(row.w)}W</span>
                </div>
              ))}
            </div>
            <p className={`font-display font-bold text-[17px] leading-snug mt-4 ${d > 0.5 ? 'text-good' : 'text-navy'}`}>
              {d > 0.5
                ? tr('Cleaning recovered {w}W.', { w: Math.round(d) })
                : d < -0.5
                  ? tr('No recovery — the retest reads {w}W lower.', { w: Math.round(-d) })
                  : tr('No change — cleaning moved nothing.')}
            </p>
            <p className="text-[13px] text-ink mt-1.5">
              {d > 0.5
                ? tr('That power was sitting under the dirt: health {a}% → {b}%. Wash this panel on a schedule and the watts stay.', { a: before.health.toFixed(1), b: after.health.toFixed(1) })
                : d < -0.5
                  ? tr('A clean panel does not lose watts to a wash. Either the sun moved between tests, or the panel is fading — retest near noon before judging it.')
                  : tr('The loss is inside the panel, not on its surface. No amount of washing buys these watts back — price the panel on its after number.')}
            </p>
            <div className="flex gap-2 mt-4">
              <button onClick={() => onOpenResult({ ...fresh.bundle, origin: 'history', record: recordFromResult({ inputs: fresh.bundle.inputs, result: fresh.bundle.result, sweep: fresh.bundle.sweep, source: fresh.bundle.sweep?.source }) })} className="flex-1 py-2.5 rounded-full bg-ivory text-navy font-display font-bold text-[13.5px]">
                View full retest result
              </button>
              <button onClick={saveRetest} disabled={savedRetest} className="flex-1 py-2.5 rounded-full btn-amber text-[13.5px] shadow-warmSm disabled:opacity-60">
                {savedRetest ? tr('Saved ✓') : tr('Save this retest')}
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  )
}

// ---------------------------------------------------------------------------
// {tr('Duel Mode')} (feature 19): two saved panels, one winner. Health decides
// (physics.duelVerdict); the card shows every measure side by side so the
// verdict can be argued with — and the curves drawn over each other.
// ---------------------------------------------------------------------------

function DuelView({ history, onBack }) {
  const { t: tr } = useLang()
  const [idA, setIdA] = useState(null)
  const [idB, setIdB] = useState(null)

  const recA = history.find((t) => t.id === idA) || null
  const recB = history.find((t) => t.id === idB) || null
  const bundleA = useMemo(() => (recA ? bundleFromRecord(recA) : null), [recA])
  const bundleB = useMemo(() => (recB ? bundleFromRecord(recB) : null), [recB])
  const verdict = bundleA && bundleB && idA !== idB ? duelVerdict(bundleA.result, bundleB.result) : null

  const picker = (title, pickedId, setPicked, otherId) => (
    <section className="card p-5">
      <p className="text-[11px] font-bold tracking-[0.14em] text-warmgrey">{title}</p>
      <div className="space-y-2 mt-3">
        {history.map((t) => {
          const on = t.id === pickedId
          return (
            <button
              key={t.id}
              onClick={() => setPicked(on ? null : t.id)}
              className={`w-full flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left ${on ? 'btn-navy' : 'bg-ivory text-navy'}`}
            >
              <GradeRing grade={t.grade} health={t.health} size={40} />
              <span className="flex-1 min-w-0">
                <span className="block text-[13px] font-bold truncate">{t.brand} · {t.model}</span>
                <span className={`block text-[11.5px] ${on ? 'text-[#CFE6F5]' : 'text-warmgrey'}`}>True {Math.round(t.correctedPmax)}W · Health {t.health.toFixed(1)}% · Fair Rs {t.fairPrice.toLocaleString('en-PK')}</span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )

  const rowVal = (key, side) => {
    const r = side === 'a' ? bundleA.result : bundleB.result
    if (key === 'watts') return `${Math.round(r.correctedPmax)}W`
    if (key === 'health') return `${r.health.toFixed(1)}%`
    if (key === 'grade') return r.grade === 'Reject' ? '✕ Reject' : `Grade ${r.grade}`
    if (key === 'fair') return `Rs ${r.fairPrice.toLocaleString('en-PK')}`
    return `Rs ${Math.round(verdict.pricePerW[side])}/W`
  }
  const ROWS = [
    { key: 'watts', label: tr('TRUE WATTS') },
    { key: 'health', label: tr('HEALTH') },
    { key: 'grade', label: tr('GRADE') },
    { key: 'fair', label: tr('FAIR PRICE') },
    { key: 'pricePerW', label: tr('FAIR PRICE / TRUE W') },
  ]
  const winnerRec = verdict ? (verdict.winner === 'a' ? recA : verdict.winner === 'b' ? recB : null) : null
  const decidedRow = verdict?.rows.find((r) => r.winner !== 'tie')

  return (
    <div className="space-y-5">
      <SubHeader title="Duel Mode" sub="Two panels. One winner. Physics referees." onBack={onBack} />
      {picker(tr('PANEL A'), idA, setIdA, idB)}
      {picker(tr('PANEL B'), idB, setIdB, idA)}

      {verdict && bundleA && bundleB && (
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card p-5">
          {winnerRec ? (
            <>
              <p className="text-[11px] font-bold tracking-[0.14em] text-amber-text flex items-center gap-1.5"><TrophyIcon size={14} /> {tr('THE WINNER')}</p>
              <p className="font-display font-bold text-navy text-[20px] leading-snug mt-1.5">
                {winnerRec.brand} {winnerRec.model} wins.
              </p>
              <p className="text-[13px] text-ink mt-1">
                {decidedRow?.key === 'health' && <>Decided on health — {bundleA.result.health.toFixed(1)}% vs {bundleB.result.health.toFixed(1)}% of the sticker is real. The healthier panel is the honest buy.</>}
                {decidedRow?.key === 'watts' && <>Health is level — decided on true watts, {Math.round(bundleA.result.correctedPmax)}W vs {Math.round(bundleB.result.correctedPmax)}W of real power.</>}
                {decidedRow?.key === 'grade' && <>{tr('Level on health and watts — decided on grade, the panel that kept its class.')}</>}
                {decidedRow?.key === 'pricePerW' && <>{tr('Level everywhere else — decided on value: the cheaper fair price for every true watt.')}</>}
              </p>
            </>
          ) : (
            <>
              <p className="text-[11px] font-bold tracking-[0.14em] text-amber-text flex items-center gap-1.5"><ScaleIcon size={14} /> {tr('DEAD HEAT')}</p>
              <p className="font-display font-bold text-navy text-[20px] leading-snug mt-1.5">{tr('Physics cannot split them.')}</p>
              <p className="text-[13px] text-ink mt-1">{tr('Same health, same watts, same value. Buy on warranty, seller trust — or whichever is cleaner.')}</p>
            </>
          )}

          <div className="mt-4">
            <IVChart
              measured={bundleA.result.points}
              genuine={bundleB.result.points}
              showGenuine
              showPmax={false}
              caption="Amber — Panel A · Sky dashed — Panel B. The curve that holds its shoulder higher, longer, is the stronger panel."
            />
          </div>

          <div className="mt-4 space-y-1.5">
            <div className="flex items-center gap-2 px-3">
              <span className="flex-1 text-[11px] font-bold text-amber-text truncate">A · {recA.brand}</span>
              <span className="w-[104px]" />
              <span className="flex-1 text-[11px] font-bold text-sky text-right truncate">B · {recB.brand}</span>
            </div>
            {ROWS.map((row) => {
              const vrow = verdict.rows.find((r) => r.key === row.key)
              const win = row.key === 'fair' ? null : vrow?.winner
              return (
                <div key={row.key} className="flex items-center gap-2 bg-ivory rounded-xl px-3 py-2.5">
                  <span className={`flex-1 font-display font-bold text-[14px] ${win === 'a' ? 'text-navy' : 'text-ink'}`}>
                    {win === 'a' && '● '}{rowVal(row.key, 'a')}
                  </span>
                  <span className="w-[104px] text-center text-[10px] font-bold tracking-wider text-warmgrey">{t(row.label)}</span>
                  <span className={`flex-1 text-right font-display font-bold text-[14px] ${win === 'b' ? 'text-navy' : 'text-ink'}`}>
                    {rowVal(row.key, 'b')}{win === 'b' && ' ●'}
                  </span>
                </div>
              )
            })}
          </div>
          <p className="text-[12px] text-warmgrey mt-3.5">{tr('Fair price uses each test’s own market rate. Health decides the duel — it is the fraction of the sticker that turned out to be true.')}</p>
        </motion.section>
      )}
      {!verdict && (
        <p className="text-[12.5px] text-warmgrey text-center">
          {history.length < 2
            ? tr('Duel needs two saved tests — run one more sweep and this page becomes a contest.')
            : idA && idA === idB
              ? tr('Same panel on both sides — pick a different panel for one side.')
              : tr('Pick one panel for each side and the duel scores itself.')}
        </p>
      )}
    </div>
  )
}

export default function History({ onOpenResult, onOpenPassport, guardId, onGuardConsumed }) {
  const { t: tr } = useLang()
  const [history, setHistory] = useState(loadHistory)
  const [query, setQuery] = useState('')
  const [confirmId, setConfirmId] = useState(null)
  const [guard, setGuard] = useState(null)
  const [view, setView] = useState('list') // list | systems | duel | clean
  const [cleanRecord, setCleanRecord] = useState(null)

  // Passport's "Retest this panel" deep-links here with a record id.
  useEffect(() => {
    if (!guardId) return
    const rec = loadHistory().find((t) => t.id === guardId)
    if (rec) setGuard(rec)
    onGuardConsumed?.()
  }, [guardId, onGuardConsumed])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return history
    return history.filter((t) => [t.brand, t.model, t.serial, t.dna].join(' ').toLowerCase().includes(q))
  }, [history, query])

  const remove = (id) => {
    setHistory(deleteTest(id))
    setConfirmId(null)
  }

  if (guard) {
    return (
      <div className="px-5 pt-6 pb-28">
        <SwapGuard record={guard} onBack={() => setGuard(null)} onOpenResult={onOpenResult} />
      </div>
    )
  }

  if (view === 'systems') {
    return (
      <div className="px-5 pt-6 pb-28">
        <SystemsView history={history} onBack={() => setView('list')} />
      </div>
    )
  }

  if (view === 'duel') {
    return (
      <div className="px-5 pt-6 pb-28">
        <DuelView history={history} onBack={() => setView('list')} />
      </div>
    )
  }

  if (view === 'clean' && cleanRecord) {
    return (
      <div className="px-5 pt-6 pb-28">
        <CleanRetest
          record={cleanRecord}
          onBack={() => { setView('list'); setCleanRecord(null) }}
          onOpenResult={onOpenResult}
          onSaved={() => setHistory(loadHistory())}
        />
      </div>
    )
  }

  return (
    <div className="px-5 pt-6 pb-28 space-y-5">
      <header>
        <h1 className="font-display font-bold text-navy text-[24px]">{tr('History')}</h1>
        <p className="text-[13px] text-warmgrey mt-0.5">{tr('Every test lives on this phone — reopen it, passport it, or retest it under Swap Guard.')}</p>
        <div className="flex gap-2 mt-3.5">
          <button onClick={() => setView('duel')} className="flex-1 py-3 rounded-full btn-navy font-display font-bold text-[13.5px] flex items-center justify-center gap-2"><SwordsIcon size={15} /> {tr('Duel Mode')}</button>
          <button onClick={() => setView('systems')} className="flex-1 py-3 rounded-full border-2 border-[#F0E2C4] text-navy font-display font-bold text-[13.5px] flex items-center justify-center gap-2"><SunIcon size={15} /> {tr('Systems & Weakest')}</button>
        </div>
      </header>

      {getStorageError() && (
        <section className="rounded-card border-2 border-amber bg-cream p-4" role="alert">
          <p className="text-[12.5px] font-semibold text-ink">⚠ {tr(getStorageError())}</p>
        </section>
      )}
      <input
        className="field"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={tr('Search brand, model, serial or DNA…')}
        aria-label="Search history"
      />

      {history.length === 0 && (
        <section className="card p-5">
          <p className="text-[14px] text-ink">{tr('No tests saved yet. Run your first sweep and it will live here — with its passport and DNA.')}</p>
        </section>
      )}
      {history.length > 0 && filtered.length === 0 && (
        <section className="card p-5">
          <p className="text-[14px] text-ink">{tr('No panel matches “{q}”. Try a brand, a model, a serial or a DNA code.', { q: query })}</p>
        </section>
      )}

      {filtered.map((t) => (
        <section key={t.id} className="card p-5">
          <div className="flex items-center gap-4">
            <GradeRing grade={t.grade} health={t.health} size={58} />
            <div className="min-w-0 flex-1">
              <p className="font-display font-semibold text-navy text-[15.5px] break-words">{t.brand} · {t.model} {(t.demo || t.source === 'demo') && <span className="text-[9.5px] font-bold text-amber-text bg-cream px-2 py-0.5 rounded-full align-middle">DEMO DATA</span>}</p>
              <p className="text-[12px] text-warmgrey">
                {new Date(t.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · Label {t.labelW}W → True {Math.round(t.correctedPmax)}W
              </p>
              <p className="text-[12px] text-warmgrey">DNA {t.dna} · Fair Rs {t.fairPrice.toLocaleString('en-PK')}</p>
            </div>
            {t.saved > 0 && (
              <p className={`font-display font-bold text-[13px] whitespace-nowrap ${(t.demo || t.source === 'demo') ? 'text-warmgrey' : 'text-good'}`}>{(t.demo || t.source === 'demo') ? 'demo ' : ''}+Rs {t.saved.toLocaleString('en-PK')}</p>
            )}
          </div>

          {confirmId === t.id ? (
            <div className="flex items-center gap-2 mt-3.5 bg-[#FDECEA] rounded-2xl px-3.5 py-2.5">
              <p className="flex-1 text-[12.5px] font-semibold text-ink">{tr('Delete this test forever?')}</p>
              <button onClick={() => remove(t.id)} className="px-3.5 py-2.5 rounded-full btn-bad text-[12.5px] font-bold">{tr('Delete')}</button>
              <button onClick={() => setConfirmId(null)} className="px-3.5 py-2.5 rounded-full bg-white text-navy text-[12.5px] font-bold">{tr('Keep')}</button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 mt-3.5">
              <button onClick={() => onOpenResult(bundleFromRecord(t))} className="btn-amber flex-1 py-3 rounded-full text-[13px] shadow-warmSm whitespace-nowrap">{tr('Result')}</button>
              <button onClick={() => onOpenPassport(t, 'history')} className="flex-1 py-3 rounded-full border-2 border-[#F0E2C4] text-navy text-[13px] font-bold whitespace-nowrap">{tr('Passport')}</button>
              <button onClick={() => setGuard(t)} className="flex-1 py-3 rounded-full border-2 border-sky-pale text-sky text-[13px] font-bold whitespace-nowrap flex items-center justify-center gap-1.5"><ShieldIcon size={14} /> {tr('Retest')}</button>
              <button onClick={() => { setCleanRecord(t); setView('clean') }} className="flex-1 py-3 rounded-full border-2 border-[#F0E2C4] text-navy text-[13px] font-bold whitespace-nowrap flex items-center justify-center gap-1.5"><SparkleIcon size={14} /> {tr('Clean')}</button>
              <button onClick={() => setConfirmId(t.id)} aria-label={`Delete test of ${t.brand} ${t.model}`} className="px-3 py-3 rounded-full text-bad text-[13px] font-bold">{tr('Delete')}</button>
            </div>
          )}
        </section>
      ))}
    </div>
  )
}
