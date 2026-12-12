import React, { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { CameraIcon } from './icons.jsx'
import { useLang } from '../lib/i18n.jsx'
import {
  hasGeminiKey, saveGeminiKey, scanLabelWithAi, inspectSurfaceWithAi,
} from '../lib/gemini.js'

// AI Panel Scan (Gemini Vision): one panel, two jobs.
//  1) Scan sticker label  → auto-fills the New Test form (non-null only).
//  2) Inspect panel surface → visible dust/cracks/discoloration/burns.
// Honesty: AI reads and sees, physics decides. AI output is labelled
// AI-read, every filled value stays editable, unsure fields stay empty,
// and manual typing always works. The user's free Gemini API key is
// entered once here and stored only on this device.
export default function AiPanelScan({ onApplyLabel, onClose }) {
  const { t } = useLang()
  const [mode, setMode] = useState('label') // label | surface
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [surface, setSurface] = useState(null)
  const [preview, setPreview] = useState(null)
  const [keySaved, setKeySaved] = useState(hasGeminiKey)
  const [keyText, setKeyText] = useState('')
  const [showKey, setShowKey] = useState(!hasGeminiKey())
  const fileRef = useRef(null)

  const labelCls = 'text-[11px] font-bold tracking-[0.14em] text-warmgrey'

  const errorText = (code) => {
    if (code === 'offline') return t('No internet — AI scan needs internet. Manual typing always works.')
    if (code === 'bad-key') return t('The API key was not accepted. Check the key and try again.')
    return t('AI scan failed. Try a clearer photo, or type the values yourself.')
  }

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPreview(URL.createObjectURL(file))
    setError(''); setNote(''); setSurface(null)
    if (!hasGeminiKey()) { setShowKey(true); return }
    setBusy(true)
    try {
      if (mode === 'label') {
        const r = await scanLabelWithAi(file)
        const filled = [r.brand, r.model, r.watts, r.voc, r.isc].some((v) => v != null)
        if (!filled) {
          setError(t('AI could not read the sticker clearly. Nothing was filled — type the values yourself.'))
        } else {
          onApplyLabel?.(r)
          setNote(t('AI read this — please check every value before testing.'))
        }
      } else {
        setSurface(await inspectSurfaceWithAi(file))
      }
    } catch (err) {
      if (err.code === 'no-key') setShowKey(true)
      else setError(errorText(err.code))
    } finally {
      setBusy(false)
    }
  }

  const advice = surface
    ? (surface.cracks || surface.burnMarks)
      ? t('Visible damage found — ask the seller about it before paying.')
      : (surface.dust === 'heavy' || surface.discoloration === 'heavy')
        ? t('Clean the panel and retest in strong sunlight.')
        : t('Surface looks clean. Now run the physics test.')
    : ''

  const saveKey = () => {
    if (saveGeminiKey(keyText)) {
      setKeySaved(hasGeminiKey())
      setKeyText('')
      setShowKey(false)
      setNote(t('Key saved on this phone.'))
      setError('')
    }
  }

  const row = (label, value) => (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-[13px] font-semibold text-ink">{label}</span>
      <span className="text-[13px] font-bold text-navy">{value}</span>
    </div>
  )

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      className="card p-5 border-2 border-amber"
    >
      <div className="flex items-center justify-between gap-2">
        <p className={labelCls}>{t('AI PANEL SCAN')}</p>
        <button onClick={onClose} className="h-10 px-4 rounded-full bg-ivory text-navy font-display font-bold text-[13.5px] shrink-0">
          {t('Close')}
        </button>
      </div>
      <p className="text-[12.5px] text-ink mt-1.5 font-semibold">{t('AI reads and sees. Physics decides.')}</p>

      <div className="flex gap-2 mt-3">
        {[
          { id: 'label', label: t('Scan sticker label') },
          { id: 'surface', label: t('Inspect panel surface') },
        ].map((m) => (
          <button
            key={m.id}
            onClick={() => { setMode(m.id); setError(''); setNote(''); setSurface(null) }}
            aria-pressed={mode === m.id}
            className={`flex-1 py-2.5 rounded-full font-display font-bold text-[13px] ${mode === m.id ? 'btn-navy' : 'bg-ivory text-navy'}`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFile} />
      <button
        onClick={() => (hasGeminiKey() ? fileRef.current?.click() : setShowKey(true))}
        disabled={busy}
        className="btn-amber w-full py-3.5 rounded-card shadow-warmSm text-[15px] mt-3 flex items-center justify-center gap-2 disabled:opacity-60"
      >
        <CameraIcon size={18} />
        {busy ? t('AI is reading the photo…') : t('Take or choose a photo')}
      </button>

      {preview && <img src={preview} alt="" className="w-full max-h-44 object-cover rounded-2xl mt-3" />}
      {note && <p className="text-[12.5px] font-semibold text-good bg-[#E7F6EE] rounded-2xl px-3.5 py-2.5 mt-3">{note}</p>}
      {error && <p className="text-[12.5px] font-semibold text-bad bg-[#FDECEA] rounded-2xl px-3.5 py-2.5 mt-3" role="alert">{error}</p>}

      {surface && (
        <div className="bg-ivory rounded-2xl px-4 py-3 mt-3">
          <p className={labelCls}>{t('Surface inspection (AI)')}</p>
          <div className="divide-y divide-[#F0E2C4] mt-1">
            {row(t('Dust'), t(surface.dust))}
            {row(t('Cracks'), t(surface.cracks ? 'yes' : 'no'))}
            {row(t('Discoloration'), t(surface.discoloration))}
            {row(t('Burn marks'), t(surface.burnMarks ? 'yes' : 'no'))}
          </div>
          {surface.overallNote && <p className="text-[12.5px] text-ink mt-2">{surface.overallNote}</p>}
          <p className="text-[13px] font-bold text-navy mt-2">{advice}</p>
        </div>
      )}

      {/* API key entry — shown when no key is saved, or on demand */}
      {showKey ? (
        <div className="border-t border-[#F0E2C4] mt-4 pt-4">
          <p className={labelCls}>{t('Gemini API key')}</p>
          <p className="text-[12.5px] text-ink leading-relaxed mt-1.5">
            {t('AI scan needs a free Gemini API key, saved only on this phone. Get one free from Google AI Studio (aistudio.google.com), then paste it here once.')}
          </p>
          <input
            className="field mt-2.5" value={keyText} onChange={(e) => setKeyText(e.target.value)}
            placeholder={t('Paste your Gemini API key')} aria-label={t('Gemini API key')}
            autoComplete="off" spellCheck={false}
          />
          <button
            onClick={saveKey} disabled={!keyText.trim()}
            className="mt-2.5 px-4 py-2.5 rounded-full btn-navy text-[13px] font-bold disabled:opacity-50"
          >
            {t('Save key on this phone')}
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between mt-3">
          <p className="text-[11.5px] text-warmgrey">{keySaved ? t('Key saved on this phone.') : ''}</p>
          <button
            onClick={() => { saveGeminiKey(''); setKeySaved(false); setShowKey(true) }}
            className="text-[11.5px] font-bold text-warmgrey underline"
          >
            {t('Remove saved key')}
          </button>
        </div>
      )}
    </motion.section>
  )
}
