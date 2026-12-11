// Sweep sources — the ONE interface every data source implements.
//
// A source is an async function:  (params) => Promise<sweep>
// where `sweep` matches the ESP32 data contract exactly:
//   { voc, isc, tempC, points: [{ v, i }] }
// (see spec §3 — the real box serves this JSON at ESP32_SWEEP_URL, and
// physics.analyzeSweep consumes this shape from any source.)
//
// Round 4: the real ESP32 source lives here too — fetch + contract
// validation + session box state — and activeSource() is now the
// box-with-demo-fallback source the engine comment promised in Round 2:
// if a real fetch has succeeded this session, TEST tries the box first
// and falls back to Demo Mode (with the reason attached) when the box
// stops answering. Screens never care which source produced a sweep;
// they read `sweep.source` ('esp32' | 'demo') and `sweep.fallbackReason`.
import { simulateSweep } from './physics.js'

export const ESP32_SWEEP_URL = 'http://192.168.4.1/api/sweep'

export function isHttpsPage() {
  return typeof location !== 'undefined' && location.protocol === 'https:'
}
export const HTTPS_BOX_MESSAGE = 'This page is HTTPS, so the browser blocks the HTTP tester box (mixed content). Open the local HTTP copy of PowerGrade to connect to the box — Demo Mode works here.'
export const ESP32_TIMEOUT_MS = 4000

const numOrNull = (x) => {
  const n = typeof x === 'string' ? parseFloat(x) : x
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

/**
 * Validate a raw box reply against the spec §3 contract and map it into
 * the exact sweep shape every other source returns. Throws a plain-words
 * Error when the reply is not a usable sweep. voc/isc fall back to values
 * derived from the points when the box omits them; tempC may be null.
 */
export function mapEsp32Response(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('The box replied with something that is not sweep data.')
  }
  if (!Array.isArray(data.points) || data.points.length < 2) {
    throw new Error('The box reply is missing its sweep points.')
  }
  const points = []
  for (const p of data.points) {
    const v = numOrNull(p?.v)
    const i = numOrNull(p?.i)
    if (v == null || i == null || v < 0 || i < 0) {
      throw new Error('The box reply contains a bad sweep point.')
    }
    points.push({ v, i })
  }
  points.sort((a, b) => a.v - b.v)
  let voc = numOrNull(data.voc)
  if (voc == null || voc <= 0) voc = Math.max(...points.map((p) => p.v))
  let isc = numOrNull(data.isc)
  if (isc == null || isc <= 0) isc = points[0].i
  const pmax = Math.max(...points.map((p) => p.v * p.i))
  if (!(voc > 0) || !(isc > 0) || !(pmax > 0)) {
    throw new Error('The box reply is all zeros — is the panel clipped on and in sun?')
  }
  const maxPointV = Math.max(...points.map((p) => p.v))
  if (maxPointV > voc * 1.05) {
    throw new Error('The box reply is inconsistent — sweep voltage exceeds its own Voc.')
  }
  // Curve quality is NOT a connection test. The resistive-PWM training
  // rig indoors legitimately returns PWM-averaged points whose fill
  // factor exceeds the plausible panel range; the box has still replied,
  // so connect and carry a plain-words warning instead of rejecting.
  // Grading honesty stays in physics.analyzeSweep (no grade outside
  // FF 0.30–0.90, weak-light refusal unchanged).
  const ff = pmax / (voc * isc)
  const plausible = ff >= 0.30 && ff <= 0.90
  const quality = {
    ff,
    plausible,
    warning: plausible
      ? null
      : `Curve shape is unusual (fill factor ${ff.toFixed(2)}) — training-rig sweep in weak light. Result is approximate; retest in strong sunlight.`,
  }
  return { voc, isc, tempC: numOrNull(data.tempC), luxMv: numOrNull(data.luxMv), luxEst: numOrNull(data.luxEst), points, quality }
}

/** One real sweep from the box. Rejects with a plain-words Error. */
export async function fetchEsp32Sweep({ timeoutMs = ESP32_TIMEOUT_MS, fetchFn } = {}) {
  const f = fetchFn || globalThis.fetch
  if (typeof f !== 'function') throw new Error('This browser cannot fetch — Demo Mode only.')
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      try { ctrl?.abort() } catch { /* already settled */ }
      reject(new Error(`The box did not answer within ${Math.round(timeoutMs / 1000)}s.`))
    }, timeoutMs)
  })
  try {
    const res = await Promise.race([
      Promise.resolve().then(() => f(ESP32_SWEEP_URL, { signal: ctrl?.signal, headers: { Accept: 'application/json' } })),
      timeout,
    ])
    if (!res || res.ok === false) throw new Error(`The box answered with HTTP ${res?.status ?? 'an unknown status'}.`)
    const data = typeof res.json === 'function' ? await res.json() : res
    return mapEsp32Response(data)
  } finally {
    clearTimeout(timer)
  }
}

// — Session box state -------------------------------------------------------
// status: 'demo' (never connected) · 'checking' · 'connected' (a real fetch
// succeeded this session) · 'unreachable' (it failed; reason says why, in
// plain words). Home's DEMO FEED label may only be replaced when status is
// 'connected' — no fake ONLINE states anywhere.
let boxState = { status: 'demo', reason: null, lastOkAt: null, qualityWarning: null }
const listeners = new Set()

export function getBoxState() { return boxState }
export function onBoxStateChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function setBoxState(patch) {
  boxState = { ...boxState, ...patch }
  listeners.forEach((fn) => fn(boxState))
}

function friendlyReason(e) {
  if (isHttpsPage()) return HTTPS_BOX_MESSAGE
  const m = (e && e.message) || ''
  if (/did not answer|timed out|timeout|abort/i.test(m)) {
    return 'No answer from the box — check it is powered and this phone is joined to its Wi-Fi.'
  }
  if (/fetch|network|load failed|unreachable|refused/i.test(m)) {
    return 'Could not reach 192.168.4.1 — check the box is powered and this phone is joined to its Wi-Fi.'
  }
  return m || 'The box could not be reached.'
}

/** The Connect button: one real fetch decides, honestly either way. */
export async function connectToBox(deps = {}) {
  if (isHttpsPage() && !deps.fetchFn) {
    setBoxState({ status: 'unreachable', reason: HTTPS_BOX_MESSAGE, qualityWarning: null })
    return { ok: false, reason: HTTPS_BOX_MESSAGE }
  }
  setBoxState({ status: 'checking', reason: null, qualityWarning: null })
  try {
    const sweep = await fetchEsp32Sweep(deps)
    setBoxState({ status: 'connected', reason: null, lastOkAt: Date.now(), qualityWarning: sweep.quality?.warning ?? null })
    return { ok: true, sweep }
  } catch (e) {
    const reason = friendlyReason(e)
    setBoxState({ status: 'unreachable', reason, qualityWarning: null })
    return { ok: false, reason }
  }
}

export function disconnectBox() {
  setBoxState({ status: 'demo', reason: null, qualityWarning: null })
}

/** Fetch a sweep for a screen that just wants fresh box data (Home). */
export async function pollBoxSweep(deps = {}) {
  try {
    const sweep = await fetchEsp32Sweep(deps)
    setBoxState({ status: 'connected', reason: null, lastOkAt: Date.now(), qualityWarning: sweep.quality?.warning ?? null })
    return sweep
  } catch (e) {
    setBoxState({ status: 'unreachable', reason: friendlyReason(e), qualityWarning: null })
    throw e
  }
}

// — Sweep sources -----------------------------------------------------------

export async function runDemoSweep(params) {
  return { ...simulateSweep(params), source: 'demo' }
}

/**
 * The source the Test flow uses. Box first when connected this session;
 * any failure flips the box state to 'unreachable' and returns a Demo
 * sweep tagged with the reason, so the UI can explain itself in plain
 * words instead of showing a dead error.
 */
export async function activeSource(params, deps = {}) {
  if (boxState.status === 'connected') {
    try {
      const sweep = await fetchEsp32Sweep(deps)
      setBoxState({ lastOkAt: Date.now(), qualityWarning: sweep.quality?.warning ?? null })
      return { ...sweep, source: 'esp32' }
    } catch (e) {
      const reason = friendlyReason(e)
      setBoxState({ status: 'unreachable', reason, qualityWarning: null })
      return { ...(await runDemoSweep(params)), fallbackReason: reason }
    }
  }
  return runDemoSweep(params)
}

// — Live Multimeter readings (feature 15) -----------------------------------
// The §3 contract has no separate live endpoint, so a live reading IS a
// sweep poll: voltage = the sweep's Voc, temperature = its tempC. On real
// hardware a sweep takes ~1s, so Live polls about once a second and skips
// a tick while a poll is still in flight.
let demoT0 = Date.now()

export function demoLiveReading() {
  const secs = (Date.now() - demoT0) / 1000
  const v = 38.4 + Math.sin(secs / 7) * 0.7 + (Math.random() - 0.5) * 0.15
  const t = 36.2 + Math.sin(secs / 25) * 1.1
  return { v: +v.toFixed(2), t: +t.toFixed(1), source: 'demo' }
}

export async function nextLiveReading(deps = {}) {
  if (boxState.status === 'connected') {
    try {
      const sweep = await pollBoxSweep({ timeoutMs: 2500, ...deps })
      return { v: sweep.voc, t: sweep.tempC, source: 'esp32' }
    } catch (e) {
      return { ...demoLiveReading(), fallbackReason: friendlyReason(e) }
    }
  }
  return demoLiveReading()
}
