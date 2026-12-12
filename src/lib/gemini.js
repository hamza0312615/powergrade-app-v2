// AI Panel Scan (Gemini Vision): reads a sticker label photo and inspects
// a panel surface photo. Honesty rules: the model is instructed to return
// null for anything not clearly readable — it must NEVER guess. AI only
// reads and reports visible condition; watts/grade/verdict always come
// from the ESP32 sweep + physics, never from AI.
//
// Secure proxy first: the Gemini key lives only as a server-side
// environment variable on the PowerGrade proxy (Vercel), never in this
// client. If the proxy is unreachable or not yet configured, a user's
// own free key (entered once, stored only in this device's
// localStorage 'pg-gemini-key') is honoured as fallback. No key is
// hardcoded.

const KEY_STORAGE = 'pg-gemini-key'
const MODEL = 'gemini-2.0-flash'
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`
export const PROXY_URL = 'https://powergrade-proxy.vercel.app/api/scan'

export function getGeminiKey() {
  try {
    const saved = localStorage.getItem(KEY_STORAGE)
    if (saved && saved.trim()) return saved.trim()
  } catch { /* storage blocked */ }
  const env = import.meta.env?.VITE_GEMINI_API_KEY
  return env && String(env).trim() ? String(env).trim() : ''
}

export function saveGeminiKey(key) {
  try {
    if (key && key.trim()) localStorage.setItem(KEY_STORAGE, key.trim())
    else localStorage.removeItem(KEY_STORAGE)
    return true
  } catch { return false }
}

export function hasGeminiKey() { return !!getGeminiKey() }

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

// Downscale large photos before upload (faster, cheaper, same readability
// for a sticker). Falls back to the original file on any failure.
async function prepareImage(file) {
  try {
    const bitmap = await createImageBitmap(file)
    const maxSide = 1280
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    if (scale >= 1 && file.size < 1500000) return { data: await fileToBase64(file), mime: file.type || 'image/jpeg' }
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
    return { data: dataUrl.split(',')[1], mime: 'image/jpeg' }
  } catch {
    return { data: await fileToBase64(file), mime: file.type || 'image/jpeg' }
  }
}

const LABEL_PROMPT = `You are reading a solar panel back-sticker label from a photo.
Return ONLY a JSON object, no markdown, no explanation, with exactly these keys:
{"brand": string|null, "model": string|null, "watts": number|null, "voc": number|null, "isc": number|null, "vmp": number|null, "imp": number|null, "confidence": "high"|"medium"|"low", "notes": string}
Rules: copy values ONLY if clearly readable in the photo. If a value is blurry, cut off, or you are unsure, return null for it. NEVER guess or invent a value. watts = maximum power (Pmax) in watts. voc = open-circuit voltage. isc = short-circuit current. vmp/imp = voltage/current at maximum power. notes: one short sentence about readability.`

const SURFACE_PROMPT = `You are inspecting a solar panel surface from a photo for visible condition only.
Return ONLY a JSON object, no markdown, no explanation, with exactly these keys:
{"dust": "none"|"light"|"heavy", "cracks": boolean, "discoloration": "none"|"light"|"heavy", "burnMarks": boolean, "overallNote": string}
Rules: report ONLY what is visibly present in the photo. Do not estimate watts, health or grade. If the photo does not show a panel surface, set dust/discoloration to "none", cracks/burnMarks to false, and say so in overallNote. overallNote: one short plain sentence.`

async function callProxy(mode, img) {
  let res
  try {
    res = await fetch(PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, imageBase64: img.data, mimeType: img.mime }),
    })
  } catch { return null }
  if (!res.ok) return null
  const json = await res.json().catch(() => null)
  return json && json.result ? json.result : null
}

async function callGemini(prompt, file, mode) {
  const img = await prepareImage(file)
  const viaProxy = await callProxy(mode, img)
  if (viaProxy) return viaProxy
  const key = getGeminiKey()
  if (!key) { const e = new Error('no-key'); e.code = 'no-key'; throw e }
  let res
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: img.mime, data: img.data } }] }],
        generationConfig: { temperature: 0, response_mime_type: 'application/json' },
      }),
    })
  } catch {
    const e = new Error('offline'); e.code = 'offline'; throw e
  }
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    const e = new Error('bad-key'); e.code = 'bad-key'; throw e
  }
  if (!res.ok) { const e = new Error('api'); e.code = 'api'; throw e }
  const json = await res.json()
  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
  const cleaned = text.replace(/```json|```/g, '').trim()
  try { return JSON.parse(cleaned) } catch {
    const e = new Error('parse'); e.code = 'parse'; throw e
  }
}

const numOrNull = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(v)
  return Number.isFinite(n) && n > 0 ? n : null
}
const strOrNull = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null)

// Returns {brand, model, watts, voc, isc, vmp, imp, confidence, notes}
// with null for anything not clearly readable.
export async function scanLabelWithAi(file) {
  const r = await callGemini(LABEL_PROMPT, file, 'label')
  return {
    brand: strOrNull(r.brand),
    model: strOrNull(r.model),
    watts: numOrNull(r.watts),
    voc: numOrNull(r.voc),
    isc: numOrNull(r.isc),
    vmp: numOrNull(r.vmp),
    imp: numOrNull(r.imp),
    confidence: ['high', 'medium', 'low'].includes(r.confidence) ? r.confidence : 'low',
    notes: strOrNull(r.notes) || '',
  }
}

// Returns {dust, cracks, discoloration, burnMarks, overallNote}.
export async function inspectSurfaceWithAi(file) {
  const r = await callGemini(SURFACE_PROMPT, file, 'surface')
  const level = (v) => (['none', 'light', 'heavy'].includes(v) ? v : 'none')
  return {
    dust: level(r.dust),
    cracks: r.cracks === true,
    discoloration: level(r.discoloration),
    burnMarks: r.burnMarks === true,
    overallNote: strOrNull(r.overallNote) || '',
  }
}
