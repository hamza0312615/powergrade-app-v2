// Sticker Scan support (feature 13).
//
// parseStickerText is a pure function: it pulls the likely identity fields
// out of free text — whether that text came from OCR of a sticker photo or
// from the user pasting the sticker's text. The user always confirms/edits
// the extracted fields before anything is used (see StickerScan component).
//
// OCR itself runs through tesseract.js loaded lazily from a CDN at the
// moment the user taps "read the sticker" — the npm package's wasm core is
// ~44MB, far too heavy to bundle into the app. If the engine cannot load
// (offline, blocked CDN), ocrImage rejects and the UI falls back to the
// paste-text / manual-entry path with an honest message.

const KNOWN_BRANDS = [
  'Jinko Solar', 'Longi', 'JA Solar', 'Canadian Solar', 'Trina Solar', 'Trina',
  'Risen', 'SunPower', 'Maxeon', 'First Solar', 'Q Cells', 'Hanwha', 'Seraphim',
  'Talesun', 'Yingli', 'Astronergy', 'Chint', 'Znshine', 'GCL', 'REC', 'Sharp',
  'Panasonic', 'LG', 'Eging', 'SolarEdge',
]

export function parseStickerText(text) {
  const raw = String(text || '')
  const flat = raw.replace(/\s+/g, ' ').trim()
  const lines = raw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
  const out = { brand: '', model: '', serial: '', labelW: null, labelVoc: null, labelIsc: null }

  // Label watts: prefer an explicit Pmax / rated-power figure; otherwise the
  // largest plausible "NNN W" on the sticker.
  let m = flat.match(/(?:Pmax|Maximum Power|Rated Power|Nominal Power|Peak Power)[^0-9]{0,14}(\d{2,4}(?:\.\d+)?)\s*W/i)
  if (m) {
    out.labelW = parseFloat(m[1])
  } else {
    const all = [...flat.matchAll(/(\d{2,4}(?:\.\d+)?)\s*W\b/g)]
      .map((x) => parseFloat(x[1]))
      .filter((v) => v >= 5 && v <= 2000)
    if (all.length) out.labelW = Math.max(...all)
  }

  m = flat.match(/Voc[^0-9]{0,10}(\d{1,3}(?:\.\d+)?)\s*V/i)
  if (m) out.labelVoc = parseFloat(m[1])
  m = flat.match(/Isc[^0-9]{0,10}(\d{1,3}(?:\.\d+)?)\s*A/i)
  if (m) out.labelIsc = parseFloat(m[1])

  // Serial: "S/N: XXX", "Serial No: XXX", or the common "SN-250-88412" form.
  m = flat.match(/(?:S\/N|Serial(?:\s*(?:No|Number)\.?)?)\s*[:#]?\s*([A-Z0-9][A-Z0-9\-]{3,})/i)
  if (m) out.serial = m[1]
  else {
    m = flat.match(/\bSN[-\s](\d[A-Z0-9\-]{3,})/i)
    if (m) out.serial = `SN-${m[1]}`
  }

  // Model: a letter-led code with at least one digit and a dash group,
  // e.g. JKM250P-60, LR5-72HPH-550M, CS3K-50P.
  m = flat.match(/\b([A-Z]{2,5}\d[A-Z0-9]*(?:-[A-Z0-9]+){1,3})\b/)
  if (m && m[1] !== out.serial) out.model = m[1]

  // Brand: known-maker list first; else the sticker's first line if it reads
  // like a name rather than a spec.
  const lower = flat.toLowerCase()
  for (const b of KNOWN_BRANDS) {
    if (lower.includes(b.toLowerCase())) { out.brand = b; break }
  }
  if (!out.brand && lines.length) {
    const first = lines[0]
    if (/[A-Za-z]{3,}/.test(first) && !/voc|isc|pmax|model|serial/i.test(first)) {
      out.brand = first.replace(/[^A-Za-z0-9 &.'-]/g, '').trim().slice(0, 40)
    }
  }
  return out
}

// --- OCR engine (lazy, CDN) -------------------------------------------------

let enginePromise = null

function loadOcrEngine() {
  if (typeof window !== 'undefined' && window.Tesseract) return Promise.resolve(window.Tesseract)
  if (!enginePromise) {
    enginePromise = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js'
      s.async = true
      s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('OCR engine failed to initialise.')))
      s.onerror = () => reject(new Error('OCR engine could not be downloaded (needs internet once).'))
      document.head.appendChild(s)
    })
    // A failed download must not poison the session: clear the cached
    // promise so a retry (e.g. after internet returns) can succeed.
    enginePromise = enginePromise.catch((err) => { enginePromise = null; throw err })
  }
  return enginePromise
}

/** Run OCR over an image (File/Blob/data-URL). Resolves with the raw text. */
export async function ocrImage(imageSource, onProgress) {
  const Tesseract = await loadOcrEngine()
  const worker = await Tesseract.createWorker('eng', 1, {
    logger: (msg) => {
      if (msg.status === 'recognizing text' && onProgress) onProgress(msg.progress)
    },
  })
  try {
    const { data } = await worker.recognize(imageSource)
    return data.text || ''
  } finally {
    await worker.terminate()
  }
}
