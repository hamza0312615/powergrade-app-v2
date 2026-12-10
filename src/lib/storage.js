// On-device data: test history + money-saved total (localStorage only).
// Real ESP32 records store their actual sweep points, so reopening them
// shows the measured curve — never a re-simulation. Demo/seed records are
// badged demo:true / source:'demo' and never count toward money saved.
import { simulateSweep, analyzeSweep } from './physics.js'

const HISTORY_KEY = 'powergrade.history.v1'

function makeRecord({ brand, model, serial, labelW, labelIsc, labelVoc, condition, askingRs, daysAgo, seedKey }) {
  const sweep = simulateSweep({ labelW, condition, labelIsc, seedKey })
  const r = analyzeSweep(sweep, { labelW, labelIsc, labelVoc, askingRs })
  const date = new Date(Date.now() - daysAgo * 86400000)
  return {
    id: `${date.getTime()}-${seedKey}`,
    date: date.toISOString(),
    brand, model, serial, labelW, labelIsc, labelVoc, condition, askingRs, seedKey,
    voc: r.voc, isc: r.isc, vmp: r.vmp, imp: r.imp, pmax: r.pmax,
    correctedPmax: r.correctedPmax, health: r.health, grade: r.grade, ff: r.ff,
    wattClass: r.wattClass, fairPrice: r.fairPrice, saved: r.saved,
    rateRsPerW: r.rateRsPerW, dna: r.dna, faultKind: r.fault.kind, tempC: r.tempC,
    demo: true, source: 'demo', gradable: r.gradable,
  }
}

// Demo seed: four clearly-labelled demo tests (saved amounts sum to
// Rs 18,450 of DEMO savings — excluded from the real money-saved total),
// the most recent being the spec's worked example (Jinko 250W, Weak).
function seedHistory() {
  const jinko = makeRecord({
    brand: 'Jinko Solar', model: 'JKM250P-60', serial: 'SN-250-88412',
    labelW: 250, labelIsc: 9.1, labelVoc: 38.5, condition: 'weak',
    askingRs: 23750, daysAgo: 0, seedKey: 'JKM250P-60',
  })
  const longi = makeRecord({
    brand: 'Longi', model: 'LR5-72HPH-550M', serial: 'SN-550-20931',
    labelW: 550, labelIsc: 13.9, labelVoc: 49.8, condition: 'healthy',
    askingRs: 0, daysAgo: 1, seedKey: 'LR5-550M',
  })
  longi.askingRs = longi.fairPrice + 4600
  longi.saved = 4600
  const ja = makeRecord({
    brand: 'JA Solar', model: 'JAM60S10-250', serial: 'SN-250-55107',
    labelW: 250, labelIsc: 9.1, labelVoc: 38.5, condition: 'healthy',
    askingRs: 0, daysAgo: 3, seedKey: 'JAM60S10',
  })
  ja.askingRs = ja.fairPrice + 3650
  ja.saved = 3650
  const canadian = makeRecord({
    brand: 'Canadian Solar', model: 'CS3K-50P', serial: 'SN-50-08712',
    labelW: 50, labelIsc: 2.95, labelVoc: 22.3, condition: 'weak',
    askingRs: 0, daysAgo: 5, seedKey: 'CS3K-50P',
  })
  canadian.askingRs = canadian.fairPrice + 4215
  canadian.saved = 4215
  return [jinko, longi, ja, canadian]
}

// Storage failures must be visible, not silent: saveHistory/saveSystems
// return false on failure and remember the reason for the UI banner.
let lastStorageError = null
export function getStorageError() { return lastStorageError }
export function clearStorageError() { lastStorageError = null }

function isRecord(x) {
  return x && typeof x === 'object' && typeof x.id === 'string'
    && Number.isFinite(x.labelW) && Number.isFinite(x.correctedPmax)
}

export function loadHistory() {
  let raw = null
  try { raw = localStorage.getItem(HISTORY_KEY) } catch { /* unavailable */ }
  if (raw != null) {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        const seedSerials = ['SN-250-88412', 'SN-550-20931', 'SN-250-55107', 'SN-50-08712']
        return parsed.filter(isRecord).map((t) => (
          !t.source && seedSerials.includes(t.serial) ? { ...t, demo: true, source: 'demo' } : t
        ))
      }
      // Wrong shape: do NOT reseed fake data over whatever was there.
      lastStorageError = 'Saved history was in an unexpected format, so it was not loaded. New tests will save normally.'
      return []
    } catch {
      lastStorageError = 'Saved history could not be read (corrupted storage). It was left untouched; new tests will save normally.'
      return []
    }
  }
  const seeded = seedHistory()
  saveHistory(seeded)
  return seeded
}

export function saveHistory(list) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list))
    return true
  } catch {
    lastStorageError = 'Could not save to this phone (storage full or blocked). This test may disappear when the app reloads.'
    return false
  }
}

export function addTest(record) {
  const existing = loadHistory()
  // Dedupe identical repeat demo saves so tapping TEST on the prefilled
  // example again does not inflate counts or totals.
  if (record.source === 'demo') {
    const dupe = existing.find((t) => t.source === 'demo' && t.dna === record.dna
      && t.serial === record.serial && t.labelW === record.labelW
      && Math.round(t.correctedPmax) === Math.round(record.correctedPmax)
      && t.askingRs === record.askingRs)
    if (dupe) return existing
  }
  const list = [record, ...existing]
  saveHistory(list)
  // Optional cloud sync (background, fire-and-forget): real tests queue
  // for Firestore when Firebase is configured + signed in. Demo records
  // are never uploaded. Any failure here must never affect saving.
  try {
    import('./firebase.js')
      .then((m) => m.queueTestForSync(record))
      .catch(() => {})
  } catch { /* sync is optional; local save already done */ }
  return list
}

// Build a history record from a completed test run. The actual sweep
// points + source are stored, so a real box test reopens with its real
// measured curve and identical numbers.
export function recordFromResult({ inputs, result, sweep = null, source = null }) {
  const now = new Date()
  const src = source || sweep?.source || inputs.source || 'demo'
  return {
    id: `${now.getTime()}-${inputs.seedKey}`,
    date: now.toISOString(),
    brand: inputs.brand || 'Unknown panel',
    model: inputs.model || '—',
    serial: inputs.serial || '—',
    labelW: inputs.labelW, labelIsc: inputs.labelIsc, labelVoc: inputs.labelVoc,
    condition: inputs.condition, askingRs: inputs.askingRs, seedKey: inputs.seedKey,
    voc: result.voc, isc: result.isc, vmp: result.vmp, imp: result.imp, pmax: result.pmax,
    correctedPmax: result.correctedPmax, health: result.health, grade: result.grade, ff: result.ff,
    wattClass: result.wattClass, fairPrice: result.fairPrice, saved: result.saved,
    rateRsPerW: result.rateRsPerW, dna: result.dna, faultKind: result.fault.kind, tempC: result.tempC,
    demo: src === 'demo', source: src, gradable: result.gradable,
    points: result.points, sunRatio: result.sunRatio ?? null,
  }
}

export function deleteTest(id) {
  const list = loadHistory().filter((t) => t.id !== id)
  saveHistory(list)
  return list
}

// Rebuild the full Result bundle ({ inputs, sweep, result, record }) from a
// saved record. Stored points (real box tests, and new demo tests) are
// analysed as-is — identical numbers. Only legacy/seed records without
// points regenerate deterministically from labelW + condition + seedKey.
export function bundleFromRecord(record) {
  const inputs = {
    brand: record.brand, model: record.model, serial: record.serial,
    labelW: record.labelW, labelIsc: record.labelIsc, labelVoc: record.labelVoc,
    condition: record.condition, askingRs: record.askingRs,
    rateRsPerW: record.rateRsPerW, seedKey: record.seedKey,
    source: record.source || (record.demo ? 'demo' : undefined),
  }
  const sweep = Array.isArray(record.points) && record.points.length >= 2
    ? { voc: record.voc, isc: record.isc, tempC: record.tempC ?? null, points: record.points, source: record.source }
    : simulateSweep({
        labelW: record.labelW, condition: record.condition,
        labelIsc: record.labelIsc, seedKey: record.seedKey,
      })
  const result = analyzeSweep(sweep, {
    labelW: record.labelW, labelIsc: record.labelIsc, labelVoc: record.labelVoc,
    rateRsPerW: record.rateRsPerW, askingRs: record.askingRs,
  })
  return { inputs, sweep, result, record, origin: 'history' }
}

export function moneySavedTotal(history = loadHistory()) {
  // Real savings only — demo/seed records never inflate this number.
  return history.filter((t) => !t.demo && t.source !== 'demo')
    .reduce((sum, t) => sum + (t.saved || 0), 0)
}

export function demoSavedTotal(history = loadHistory()) {
  return history.filter((t) => t.demo || t.source === 'demo')
    .reduce((sum, t) => sum + (t.saved || 0), 0)
}

// Systems (feature 17, Round 5): named groups of saved tests — one rooftop,
// one string of panels. A system stores only record ids; the records
// themselves stay in history, so deleting a test quietly shrinks any system
// it belonged to (the Systems view resolves ids against live history).
const SYSTEMS_KEY = 'powergrade.systems.v1'

export function loadSystems() {
  try {
    const raw = localStorage.getItem(SYSTEMS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.filter((x) => x && typeof x.id === 'string' && Array.isArray(x.recordIds))
      }
      lastStorageError = 'Saved systems were in an unexpected format, so they were not loaded.'
    }
  } catch {
    lastStorageError = 'Saved systems could not be read (corrupted storage).'
  }
  return []
}

export function saveSystems(list) {
  try {
    localStorage.setItem(SYSTEMS_KEY, JSON.stringify(list))
    return true
  } catch {
    lastStorageError = 'Could not save to this phone (storage full or blocked).'
    return false
  }
}

export function createSystem(name, recordIds) {
  const system = {
    id: `sys-${Date.now()}`,
    name: (name || '').trim() || 'Unnamed system',
    recordIds: [...recordIds],
    createdAt: new Date().toISOString(),
  }
  saveSystems([system, ...loadSystems()])
  return system
}

export function deleteSystem(id) {
  const list = loadSystems().filter((s) => s.id !== id)
  saveSystems(list)
  return list
}
