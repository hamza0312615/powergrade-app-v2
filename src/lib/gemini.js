// AI Panel Scan (Gemini Vision): reads a sticker label photo and inspects
// a panel surface photo. Honesty rules: the model is instructed to return
// null for anything not clearly readable — it must NEVER guess. AI only
// reads and reports visible condition; watts/grade/verdict always come
// from the ESP32 sweep + physics, never from AI.
//
// Secure proxy only: the Gemini key lives only as a server-side
// environment variable on the PowerGrade proxy (Vercel), never in this
// client. There is no key entry in the app. If the proxy is unreachable
// or not yet configured, callers get a 'server-not-live' error and the
// UI tells the user plainly to type values manually — never fake data.

export const PROXY_URL = 'https://powergrade-proxy.vercel.app/api/scan'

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

async function callGemini(file, mode) {
  const img = await prepareImage(file)
  const viaProxy = await callProxy(mode, img)
  if (viaProxy) return viaProxy
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const e = new Error('offline'); e.code = 'offline'; throw e
  }
  const e = new Error('server-not-live'); e.code = 'server-not-live'; throw e
}

const numOrNull = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(v)
  return Number.isFinite(n) && n > 0 ? n : null
}
const strOrNull = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null)

// Returns {brand, model, watts, voc, isc, vmp, imp, confidence, notes}
// with null for anything not clearly readable.
export async function scanLabelWithAi(file) {
  const r = await callGemini(file, 'label')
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
  const r = await callGemini(file, 'surface')
  const level = (v) => (['none', 'light', 'heavy'].includes(v) ? v : 'none')
  return {
    dust: level(r.dust),
    cracks: r.cracks === true,
    discoloration: level(r.discoloration),
    burnMarks: r.burnMarks === true,
    overallNote: strOrNull(r.overallNote) || '',
  }
}
