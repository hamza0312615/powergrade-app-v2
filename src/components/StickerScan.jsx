import React, { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { ocrImage, parseStickerText } from '../lib/ocr.js'
import { CameraIcon } from './icons.jsx'
import { useLang } from '../lib/i18n.jsx'

// Sticker Scan (feature 13): photograph the panel's back sticker → OCR in the
// browser → extract the likely identity → the user CONFIRMS/edits every field
// before anything reaches the Test form. Nothing is saved by this component;
// the fields only apply when the user taps "Use these details", and they are
// only persisted later, with the test itself.
//
// Fallback (honest): if the OCR engine can't load or finds nothing, the same
// confirm form opens for manual entry, and the user can also paste the
// sticker's text (e.g. copied from their phone's photo text select) and have
// the same extractor read it.

const emptyDraft = { brand: '', model: '', serial: '', labelW: '', labelVoc: '', labelIsc: '' }

export default function StickerScan({ onApply, onClose }) {
  const { t } = useLang()
  const [phase, setPhase] = useState('pick') // pick | reading | confirm | failed
  const [progress, setProgress] = useState(0)
  const [preview, setPreview] = useState(null)
  const [rawText, setRawText] = useState('')
  const [pasteText, setPasteText] = useState('')
  const [notice, setNotice] = useState('')
  const [draft, setDraft] = useState(emptyDraft)
  const fileRef = useRef(null)

  const toDraft = (found) => ({
    brand: found.brand || '',
    model: found.model || '',
    serial: found.serial || '',
    labelW: found.labelW != null ? String(found.labelW) : '',
    labelVoc: found.labelVoc != null ? String(found.labelVoc) : '',
    labelIsc: found.labelIsc != null ? String(found.labelIsc) : '',
  })

  const foundAny = (f) => f.brand || f.model || f.serial || f.labelW != null || f.labelVoc != null || f.labelIsc != null

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setPreview(URL.createObjectURL(file))
    setPhase('reading')
    setProgress(0)
    setNotice('')
    try {
      const text = await ocrImage(file, setProgress)
      setRawText(text)
      const found = parseStickerText(text)
      setDraft(toDraft(found))
      if (foundAny(found)) {
        setNotice(t('Read from your photo — check every field against the sticker before using it.'))
      } else {
        setNotice(t('The photo was read but no sticker fields stood out. Type them in below, or paste the sticker text.'))
      }
      setPhase('confirm')
    } catch (err) {
      setDraft(emptyDraft)
      setNotice(`${err.message} No problem — type the sticker details below, or paste the sticker text and let the extractor read it.`)
      setPhase('failed')
    }
  }

  const handlePaste = () => {
    const found = parseStickerText(pasteText)
    setRawText(pasteText)
    setDraft(toDraft(found))
    setNotice(foundAny(found)
      ? t('Extracted from your pasted text — check every field against the sticker.')
      : t('No fields stood out in that text. Type them in below.'))
    setPhase('confirm')
  }

  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }))
  const numOrNull = (s) => {
    const v = parseFloat(s)
    return Number.isFinite(v) ? v : null
  }

  const apply = () => {
    onApply({
      brand: draft.brand.trim(),
      model: draft.model.trim(),
      serial: draft.serial.trim(),
      labelW: numOrNull(draft.labelW),
      labelVoc: numOrNull(draft.labelVoc),
      labelIsc: numOrNull(draft.labelIsc),
    })
  }

  const labelCls = 'text-[11px] font-bold tracking-[0.14em] text-warmgrey'

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      className="card p-5 border-2 border-sky-pale"
    >
      <div className="flex items-center justify-between">
        <p className={labelCls}>{t('SCAN THE BACK STICKER')}</p>
        <button onClick={onClose} aria-label="Close sticker scan" className="h-10 px-4 rounded-full bg-ivory text-navy font-display font-bold text-[13.5px] shrink-0">{t('✕ Close')}</button>
      </div>

      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFile} />

      {phase === 'pick' && (
        <div className="mt-3 space-y-3">
          <button onClick={() => fileRef.current?.click()} className="w-full py-3.5 rounded-card btn-sky font-display font-bold text-[15px] shadow-warmSm flex items-center justify-center gap-2">
            <CameraIcon size={18} /> {t('Take / choose sticker photo')}
          </button>
          <p className="text-[12px] text-warmgrey">
            {t('The photo is read on this phone (OCR in the browser) — it is never uploaded anywhere. First use downloads the reading engine once, so it needs internet that one time.')}
          </p>
          <div>
            <p className={labelCls}>{t('OR PASTE THE STICKER TEXT')}</p>
            <textarea
              className="field mt-2 font-body font-normal text-[13.5px]" rows={3} value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={t('e.g. copy the text from the sticker photo in your gallery and paste it here')}
              aria-label="Paste sticker text"
            />
            <button
              onClick={handlePaste} disabled={!pasteText.trim()}
              className="mt-2 px-4 py-2.5 rounded-full bg-ivory text-navy text-[13px] font-bold disabled:opacity-50"
            >
              {t('Read this text')}
            </button>
          </div>
        </div>
      )}

      {phase === 'reading' && (
        <div className="mt-4 space-y-3">
          {preview && <img src={preview} alt="Panel back sticker" className="w-full max-h-44 object-cover rounded-2xl" />}
          <p className="text-[13.5px] font-semibold text-navy">{t('Reading the sticker…')} {Math.round(progress * 100)}%</p>
          <div className="h-1.5 bg-ivory rounded-full overflow-hidden">
            <div className="h-full bg-sky rounded-full transition-all duration-150" style={{ width: `${Math.max(4, progress * 100)}%` }} />
          </div>
        </div>
      )}

      {(phase === 'confirm' || phase === 'failed') && (
        <div className="mt-3 space-y-3">
          {preview && <img src={preview} alt="Panel back sticker" className="w-full max-h-36 object-cover rounded-2xl" />}
          {notice && <p className="text-[12.5px] text-ink bg-sky-pale rounded-2xl px-3.5 py-2.5">{notice}</p>}
          <div className="space-y-2.5">
            <input className="field" value={draft.brand} onChange={set('brand')} placeholder={t('Brand / factory')} aria-label="Brand or factory" />
            <div className="grid grid-cols-2 gap-2.5">
              <input className="field" value={draft.model} onChange={set('model')} placeholder={t('Model')} aria-label="Model" />
              <input className="field" value={draft.serial} onChange={set('serial')} placeholder={t('Serial number')} aria-label="Serial number" />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <input className="field" value={draft.labelW} onChange={set('labelW')} inputMode="decimal" placeholder={t('Watts')} aria-label="Label watts" />
              <input className="field" value={draft.labelVoc} onChange={set('labelVoc')} inputMode="decimal" placeholder="Voc (V)" aria-label="Label Voc" />
              <input className="field" value={draft.labelIsc} onChange={set('labelIsc')} inputMode="decimal" placeholder="Isc (A)" aria-label="Label Isc" />
            </div>
          </div>
          <p className="text-[12px] text-warmgrey">{t('Confirm against the sticker — nothing is saved until you run the test with these details.')}</p>
          <div className="flex gap-2.5">
            <button onClick={apply} className="btn-amber flex-1 py-3 rounded-card shadow-warmSm text-[14.5px]">{t('Use these details')}</button>
            <button onClick={() => setPhase('pick')} className="px-4 py-3 rounded-card border-2 border-[#F0E2C4] text-navy font-display font-bold text-[14.5px]">{t('Retry')}</button>
          </div>
          {rawText && (
            <details>
              <summary className="text-[12px] font-semibold text-sky cursor-pointer">{t('What the scan read (raw text)')}</summary>
              <pre className="text-[11px] text-ink bg-ivory rounded-2xl p-3 mt-2 whitespace-pre-wrap break-words max-h-32 overflow-auto">{rawText}</pre>
            </details>
          )}
        </div>
      )}
    </motion.section>
  )
}
