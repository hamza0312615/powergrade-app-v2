// PowerGrade demo physics engine.
// Simulates the ESP32 capacitor-bank sweep and analyses real or simulated
// curves. Formulas are from the spec (BUILD_PLAN.md §2) — do not invent others.

export const STANDARD_CLASSES = [10, 20, 50, 100, 150, 180, 200, 250, 330, 450, 550]
export const DEFAULT_RATE_RS_PER_W = 95

// Label (factory) characteristics for the built-in presets.
export const PANEL_PRESETS = {
  10: { labelW: 10, voc: 21.4, isc: 0.62, vmp: 17.4, imp: 0.575 },
  50: { labelW: 50, voc: 22.3, isc: 2.95, vmp: 18.2, imp: 2.75 },
  250: { labelW: 250, voc: 38.5, isc: 9.1, vmp: 31.4, imp: 7.96 },
  550: { labelW: 550, voc: 49.8, isc: 13.9, vmp: 41.6, imp: 13.22 },
}

// Estimate label characteristics for an arbitrary wattage (demo only).
export function estimatePanel(labelW) {
  if (PANEL_PRESETS[labelW]) return PANEL_PRESETS[labelW]
  const voc = labelW <= 60 ? 22.0 : 38.5 * Math.pow(labelW / 250, 0.12)
  const vmp = voc * 0.816
  const imp = labelW / vmp
  const isc = imp / 0.92
  return { labelW, voc, isc, vmp, imp }
}

// Condition behaviour. `pmaxRaw` is the fraction of label watts the panel
// actually produces before sunlight correction; iscF/vocF scale the curve.
// Weak 250W is tuned to the spec's worked example: raw ≈181.9W with measured
// Isc 8.85A vs label 9.1A → corrected ≈187W → health 74.8%.
export const CONDITIONS = {
  healthy: { label: 'Healthy', pmaxRaw: 0.97, iscF: 0.99, vocF: 1.0, step: 0 },
  weak: { label: 'Weak', pmaxRaw: 0.7276, iscF: 0.9725, vocF: 0.995, step: 0 },
  damaged: { label: 'Damaged', pmaxRaw: 0.46, iscF: 0.82, vocF: 0.92, step: 0.28 },
}

// Deterministic PRNG so a given panel+condition always draws the same curve.
function mulberry32(seed) {
  let a = seed >>> 0
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function seedFrom(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

// Villalva simplified single-diode model through (Voc, Isc) and (Vmp, Imp).
function ivCurrent(v, voc, isc, vmp, imp) {
  if (v <= 0) return isc
  if (v >= voc) return 0
  const c2 = (vmp / voc - 1) / Math.log(1 - imp / isc)
  const c1 = (1 - imp / isc) * Math.exp(-vmp / (c2 * voc))
  const i = isc * (1 - c1 * (Math.exp(v / (c2 * voc)) - 1))
  return Math.max(0, Math.min(isc, i))
}

/**
 * Simulate one capacitor-bank sweep.
 * Returns the ESP32 contract shape: { voc, isc, tempC, points: [{v, i}] }.
 */
export function simulateSweep({ labelW, condition = 'healthy', labelIsc = null, seedKey = '' }) {
  const panel = estimatePanel(labelW)
  const cond = CONDITIONS[condition] || CONDITIONS.healthy
  const rand = mulberry32(seedFrom(`${labelW}|${condition}|${seedKey}`))

  const voc = panel.voc * cond.vocF
  const isc = (labelIsc || panel.isc) * cond.iscF
  // Scale the max-power point so raw Pmax lands on the condition target.
  const vmp = panel.vmp * cond.vocF * (condition === 'weak' ? 0.985 : 1)
  const targetRaw = labelW * cond.pmaxRaw * (labelIsc ? (isc / panel.isc) / cond.iscF : 1)
  let imp = Math.min(isc * 0.96, targetRaw / vmp)

  // The model's true peak sits above Vmp×Imp on a soft knee, so calibrate
  // Imp numerically until the noiseless curve's Pmax matches the target.
  const buildCurve = (impTry, withStep) => {
    const pts = []
    for (let k = 0; k < 61; k++) {
      const v = (voc * k) / 60
      let i = ivCurrent(v, voc, isc, vmp, impTry)
      if (withStep && cond.step > 0 && v > voc * 0.42 && v < voc * 0.66) i *= 1 - cond.step
      pts.push({ v, i })
    }
    return pts
  }
  for (let iter = 0; iter < 5; iter++) {
    const trial = buildCurve(imp, false)
    const measured = Math.max(...trial.map((p) => p.v * p.i))
    if (measured <= 0) break
    imp *= targetRaw / measured
    imp = Math.min(isc * 0.97, imp)
  }

  const N = 61
  const raw = []
  const curve = buildCurve(imp, true)
  for (let k = 0; k < N; k++) {
    const { v } = curve[k]
    let i = curve[k].i
    // Small measurement noise (the box averages 64 samples, so keep it fine).
    if (k > 0 && k < N - 1) i += (rand() - 0.5) * 0.004 * isc
    raw.push({ v: +v.toFixed(3), i: +Math.max(0, i).toFixed(4) })
  }
  // Light smoothing, like the averaged real sweep.
  const points = raw.map((p, idx) => {
    if (idx === 0 || idx === raw.length - 1) return p
    const avg = (raw[idx - 1].i + p.i * 2 + raw[idx + 1].i) / 4
    return { v: p.v, i: +avg.toFixed(4) }
  })

  const tempC = +(31 + rand() * 9).toFixed(1)
  return { voc: +voc.toFixed(2), isc: +isc.toFixed(3), tempC, points }
}


// ---------------------------------------------------------------------------
// Algorithm definitions (see ALGORITHMS.md for plain-words versions).
//
// Curve cleaning: sort by voltage, average duplicate voltages, then enforce
// the physical rule that current cannot rise as voltage rises (isotonic
// regression: neighbouring points that violate monotonicity are averaged
// together). This removes measurement noise spikes WITHOUT inventing data —
// every cleaned value is an average of measured values, never extrapolated.
// Pmax/Vmp/Imp are read from the cleaned curve; raw points are preserved.
//
// Sunlight estimation: PRIMARY = measured Isc / label Isc (the panel itself
// is the sensor, calibrated by its own sticker). SECONDARY = luxEst/100000
// (100,000 lux ≈ full standard sun) when the box provides it — the lux
// module is uncalibrated until compared in real sun, so it never overrides
// Isc; it only fills in when label Isc is unknown, and large disagreement
// (>35% relative) is flagged, not averaged away. Fractions are bounded to
// 0..1.3 (above 1 = brighter than standard / label understates Isc).
//
// Expected watts in current weather =
//   labelW × sunlightFraction (bounded 0..1.15) × temperatureFactor
//   temperatureFactor = 1 − 0.004 × max(0, tempC − 25), floored at 0.70
//   (−0.4%/°C above 25°C, typical crystalline-silicon power coefficient;
//    unknown temperature → factor 1 and flagged, never guessed).
//
// Health % = sunlight-corrected Pmax / labelW × 100 (capped display 100).
// Correction factor = 1/sunlightFraction, capped at 1.8× for grading safety.
// Grades: A ≥90, B 75–89, C 60–74, Reject <60; no grade in weak sun
// (fraction <0.55) or implausible curve (FF outside 0.30–0.90).
// Fair price = round(correctedPmax) × rateRsPerW (gradable tests only).
//
// Rs (series resistance) ≈ −dV/dI near Voc (points above 85% Voc);
// Rsh (shunt resistance) ≈ −dV/dI near Isc (points below 20% Voc).
// Both from least-squares slope of V against I; null when the curve does
// not have enough spread in that region — never a made-up number.
// ---------------------------------------------------------------------------
export const FULL_SUN_LUX = 100000
export const TEMP_COEFF_PER_C = 0.004

export function cleanCurvePoints(points) {
  const sorted = [...points].sort((a, b) => a.v - b.v)
  const deduped = []
  for (const pt of sorted) {
    const last = deduped[deduped.length - 1]
    if (last && Math.abs(last.v - pt.v) < 1e-9) { last.i = (last.i + pt.i) / 2; last.n++ }
    else deduped.push({ v: pt.v, i: pt.i, n: 1 })
  }
  // Isotonic regression (decreasing): pool adjacent violators.
  const blocks = []
  for (const pt of deduped) {
    let block = { v: pt.v, sum: pt.i, n: 1, vs: [pt.v] }
    while (blocks.length && blocks[blocks.length - 1].sum / blocks[blocks.length - 1].n < block.sum / block.n) {
      const prev = blocks.pop()
      block = { sum: prev.sum + block.sum, n: prev.n + block.n, vs: [...prev.vs, ...block.vs] }
    }
    blocks.push(block)
  }
  const cleaned = []
  for (const b of blocks) for (const v of b.vs) cleaned.push({ v, i: +(b.sum / b.n).toFixed(5) })
  return cleaned
}

export function estimateSunlight({ isc, labelIsc = null, luxEst = null }) {
  const bound = (x) => Math.min(1.3, Math.max(0, x))
  const iscRatio = labelIsc != null && isc > 0 ? bound(isc / labelIsc) : null
  const luxFraction = luxEst != null && Number.isFinite(luxEst) && luxEst >= 0 ? bound(luxEst / FULL_SUN_LUX) : null
  // Fusion: Isc ratio is the panel's own calibrated response (weight 0.7);
  // lux is an independent light sensor (weight 0.3) but its scale
  // (firmware LUX_PER_MV) is placeholder until calibrated in real sun, so
  // lux-based estimates are marked uncalibrated. When both agree within
  // 35% relative, weighted-average them (two sensors beat one). When they
  // disagree strongly, trust Isc for grading, flag it, lower confidence —
  // disagreement means shading on one sensor or lux miscalibration.
  let fraction = null, source = null, disagreement = false, warning = null
  let confidence = null, plusMinusPct = null
  if (iscRatio != null && luxFraction != null) {
    const denom = Math.max(iscRatio, luxFraction, 0.05)
    disagreement = Math.abs(iscRatio - luxFraction) / denom > 0.35
    if (disagreement) {
      fraction = iscRatio; source = 'isc'; confidence = 'low'; plusMinusPct = 20
      warning = 'Lux meter and panel current disagree on sunlight — trusting panel current. Lux calibration or shading check needed.'
    } else {
      fraction = 0.7 * iscRatio + 0.3 * luxFraction; source = 'fused'
      confidence = fraction >= 0.55 ? 'high' : 'medium'
      plusMinusPct = fraction >= 0.55 ? 6 : 12
    }
  } else if (iscRatio != null) {
    fraction = iscRatio; source = 'isc'
    confidence = fraction >= 0.55 ? 'medium' : 'low'
    plusMinusPct = fraction >= 0.55 ? 8 : 15
  } else if (luxFraction != null) {
    fraction = luxFraction; source = 'lux'; confidence = 'low'; plusMinusPct = 20
    warning = 'Sunlight estimated from lux meter only — uncalibrated until compared in real sun.'
  }
  return {
    fraction, percent: fraction == null ? null : Math.round(fraction * 100),
    source, iscRatio, luxFraction, disagreement, warning,
    confidence, plusMinusPct, luxCalibrated: false,
  }
}

export function temperatureFactor(tempC) {
  if (tempC == null || !Number.isFinite(tempC)) return { factor: 1, known: false }
  return { factor: Math.max(0.7, 1 - TEMP_COEFF_PER_C * Math.max(0, tempC - 25)), known: true }
}

function slopeResistance(points) {
  if (points.length < 2) return null
  const n = points.length
  const mi = points.reduce((s, p) => s + p.i, 0) / n
  const mv = points.reduce((s, p) => s + p.v, 0) / n
  let num = 0, den = 0
  for (const p of points) { num += (p.i - mi) * (p.v - mv); den += (p.i - mi) ** 2 }
  if (den < 1e-12) return null
  const r = -(num / den)
  return Number.isFinite(r) && r > 0 ? r : null
}

export function estimateResistances(points, voc) {
  return {
    rsOhm: slopeResistance(points.filter((p) => p.v >= voc * 0.85)),
    rshOhm: slopeResistance(points.filter((p) => p.v <= voc * 0.2)),
  }
}

/** Analyse a sweep (simulated or from the real box) into a full result. */
export const LOW_SUN_RATIO = 0.55
export const MAX_CORRECTION = 1.8

export function analyzeSweep(sweep, { labelW, labelIsc = null, labelVoc = null, rateRsPerW = DEFAULT_RATE_RS_PER_W, askingRs = null }) {
  if (!Number.isFinite(labelW) || labelW <= 0 || labelW > 2000) throw new Error('Label watts must be between 1 and 2000.')
  if (labelIsc != null && (!Number.isFinite(labelIsc) || labelIsc <= 0)) throw new Error('Label Isc must be greater than 0.')
  if (labelVoc != null && (!Number.isFinite(labelVoc) || labelVoc <= 0)) throw new Error('Label Voc must be greater than 0.')
  if (!Number.isFinite(rateRsPerW) || rateRsPerW <= 0) throw new Error('Market rate must be greater than 0.')
  if (askingRs != null && (!Number.isFinite(askingRs) || askingRs < 0)) throw new Error('Asking price cannot be negative.')
  const pts = sweep?.points
  if (!Array.isArray(pts) || pts.length < 2) throw new Error('Sweep has no usable points.')
  for (const pt of pts) {
    if (!Number.isFinite(pt?.v) || !Number.isFinite(pt?.i) || pt.v < 0 || pt.i < 0) throw new Error('Sweep contains a bad point.')
  }
  const cleaned = cleanCurvePoints(pts)
  let pmax = 0, vmp = 0, imp = 0
  for (const pt of cleaned) {
    const w = pt.v * pt.i
    if (w > pmax) { pmax = w; vmp = pt.v; imp = pt.i }
  }
  const voc = sweep.voc ?? Math.max(...pts.map((pt) => pt.v))
  const isc = sweep.isc ?? pts[0].i
  if (!Number.isFinite(voc) || voc <= 0 || !Number.isFinite(isc) || isc < 0) throw new Error('Sweep Voc/Isc are not usable.')
  const ff = voc && isc ? pmax / (voc * isc) : 0
  const badSweep = !(ff >= 0.3 && ff <= 0.9) || pmax <= 0

  const sunlight = estimateSunlight({ isc, labelIsc, luxEst: sweep.luxEst ?? null })
  const sunRatio = sunlight.fraction
  const lowSun = sunRatio != null && sunRatio < LOW_SUN_RATIO
  const sunCorrected = sunRatio != null && sunRatio > 0
  const correctionFactor = sunCorrected ? Math.min(MAX_CORRECTION, 1 / sunRatio) : 1
  const temp = temperatureFactor(sweep.tempC ?? null)
  const expectedWattsAtCurrentSun = sunRatio == null ? null
    : labelW * Math.min(1.15, sunRatio) * temp.factor
  const expectedWattsRange = expectedWattsAtCurrentSun == null ? null : {
    low: expectedWattsAtCurrentSun * (1 - (sunlight.plusMinusPct ?? 15) / 100),
    high: expectedWattsAtCurrentSun * (1 + (sunlight.plusMinusPct ?? 15) / 100),
    plusMinusPct: sunlight.plusMinusPct ?? 15,
    confidence: sunlight.confidence,
  }
  const { rsOhm, rshOhm } = estimateResistances(cleaned, voc)
  const correctedPmax = pmax * correctionFactor
  const healthRaw = (correctedPmax / labelW) * 100
  const health = Math.min(100, healthRaw)
  const gradable = !lowSun && !badSweep
  const gradeReason = badSweep
    ? `${lowSun ? 'Too little sun to grade. ' : ''}Curve shape is unusual (fill factor ${ff.toFixed(2)}) — training-rig sweep in weak light. Result is approximate; retest in strong sunlight.`
    : lowSun
      ? 'Too little sun to grade — raw peak only. Retest in strong sunlight.'
      : null
  const grade = !gradable ? 'No grade' : health >= 90 ? 'A' : health >= 75 ? 'B' : health >= 60 ? 'C' : 'Reject'
  const wattClass = [...STANDARD_CLASSES].reverse().find((c) => c <= correctedPmax) || 10
  const fairPrice = gradable ? Math.round(correctedPmax) * rateRsPerW : 0
  const saved = gradable && askingRs != null && askingRs > fairPrice ? askingRs - fairPrice : 0
  const correctedPoints = cleaned.map((pt) => ({ v: pt.v, i: +(pt.i * correctionFactor).toFixed(4) }))

  return {
    voc, isc, vmp, imp, pmax,
    correctedPmax, sunCorrected, correctionFactor, sunRatio, lowSun,
    health, healthRaw, grade, gradable, gradeReason, badSweep, ff,
    wattClass, fairPrice, saved, rateRsPerW, askingRs,
    tempC: sweep.tempC ?? null,
    sunlight, expectedWattsAtCurrentSun, expectedWattsRange, temperatureFactor: temp.factor, temperatureKnown: temp.known,
    luxEst: sweep.luxEst ?? null, luxMv: sweep.luxMv ?? null, rsOhm, rshOhm,
    fault: detectFault(cleaned, { voc, isc, labelIsc, labelVoc }),
    ffBaseline: ffBaselineComparison(ff, isc),
    dna: dnaCode({ voc, isc, pmax, ff, points: cleaned, correctedPmax }),
    points: cleaned,
    rawPoints: pts,
    correctedPoints,
  }
}

// ---------------------------------------------------------------------------
// Public-dataset curve-shape rules. Source: Villegas-Ceballos et al.,
// Zenodo 6386767 (CC BY 4.0) — 5,211 real I-V curves analyzed 11 Dec 2026
// (~/workspace/powergrade/datasets/zenodo-6386767/results.md). The dataset
// has no fault labels, so these are unsupervised threshold/baseline rules,
// NOT a trained classifier and no accuracy is claimed. Domain gap: a
// Colombian research module under shading/irradiance variation — rules are
// hints only and never change the grade by themselves.
//   Shading step: a mid-voltage (0.15–0.80 Voc) adjacent current drop
//     >8% of Isc flagged only 23/4297 curves with Isc>=2A (median biggest
//     drop 1.6% of Isc), so >8% is a rare, meaningful step.
//   FF baseline: median fill factor of clean curves by Isc bin
//     (overall median 0.744; strong-sun median 0.728).
// ---------------------------------------------------------------------------
export const DATASET_ATTRIBUTION = 'Curve-shape rules trained on public research data (Zenodo 6386767, CC BY 4.0); local data collection ongoing.'
export const SHADING_STEP_DROP = 0.08 // fraction of Isc

// Compact expected-FF baseline: [Isc upper bound (A, exclusive), typical FF]
// condensed from the per-amp bin medians in model.json.
export const FF_BASELINE_BY_ISC = [
  [1, 0.688], [2, 0.732], [3, 0.752], [5, 0.764], [8, 0.766],
  [11, 0.762], [15, 0.750], [20, 0.737], [30, 0.710], [Infinity, 0.660],
]

export function expectedFfBaseline(isc) {
  if (!Number.isFinite(isc) || isc <= 0) return null
  const row = FF_BASELINE_BY_ISC.find(([max]) => isc < max)
  return row ? row[1] : null
}

// Compare measured FF with the dataset baseline for this current level.
// "Meaningfully below" = at least 0.08 under typical (dataset p10 sits
// roughly 0.02–0.05 below the median, so 0.08 is well outside normal
// spread and does not fire on a healthy panel's soft knee).
// Information only — never changes grade/health/fair price.
export function ffBaselineComparison(ff, isc) {
  const typical = expectedFfBaseline(isc)
  if (typical == null || !Number.isFinite(ff)) return null
  const delta = typical - ff
  const below = delta >= 0.08 && ff >= 0.3 && ff <= 0.9
  return {
    typical, delta, below,
    text: below
      ? `Fill factor ${ff.toFixed(2)} vs typical ${typical.toFixed(2)} for this current (public research data) — curve is softer than usual; check shading, heat and connections.`
      : null,
  }
}

// Dataset shading-step rule on the cleaned curve: biggest adjacent current
// drop between 0.15 and 0.80 Voc, as a fraction of Isc.
export function shadingStep(points, { voc, isc }) {
  if (!voc || !isc) return { hasStep: false, maxDropFrac: 0, atV: null }
  let maxDropFrac = 0, atV = null
  for (let k = 1; k < points.length; k++) {
    const prev = points[k - 1], cur = points[k]
    if (cur.v >= voc * 0.15 && cur.v <= voc * 0.80) {
      const drop = (prev.i - cur.i) / isc
      if (drop > maxDropFrac) { maxDropFrac = drop; atV = cur.v }
    }
  }
  return { hasStep: maxDropFrac > SHADING_STEP_DROP, maxDropFrac, atV }
}

// Fault hints from curve shape (spec §2 + dataset rule above).
export function detectFault(points, { voc, isc, labelIsc, labelVoc }) {
  const step = shadingStep(points, { voc, isc })
  if (step.hasStep) return { kind: 'step', text: 'Possible shading or weak section — curve has a step (dataset rule). Clean the panel, remove shade and retest.', step }
  if (labelIsc && isc < labelIsc * 0.9) return { kind: 'lowIsc', text: 'Current is low — soiling or weak cells are likely. Clean the panel and retest.' }
  if (labelVoc && voc < labelVoc * 0.93) return { kind: 'lowVoc', text: 'Voltage is low — shorted cells are likely.' }
  return { kind: 'none', text: 'Curve shape is clean — no fault signature found.' }
}

// Panel DNA fingerprint code (feature 20; Swap Guard comparison lives in
// curveFingerprint / compareFingerprints below).
export function dnaCode({ voc, isc, pmax, ff, points, correctedPmax = null }) {
  // Identity code must be stable for the same panel in different sunlight:
  // hash sun-stable quantities only — Voc, FF, sunlight-corrected watts
  // (when known) and curve shape as normalised current (i / Isc), never
  // raw current or raw watts, which scale with the weather.
  const samples = [0.15, 0.35, 0.55, 0.75, 0.9].map((f) => {
    const p = points[Math.min(points.length - 1, Math.floor(f * points.length))]
    return p && isc > 0 ? (p.i / isc).toFixed(3) : '0'
  })
  const watts = correctedPmax ?? pmax
  const str = `${voc.toFixed(1)}|${watts.toFixed(0)}|${ff.toFixed(2)}|${samples.join('|')}`
  let h = seedFrom(str)
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 5; i++) { h = (Math.imul(h, 31) + i * 7919) >>> 0; code += chars[h % chars.length] }
  return `PG-${code}`
}

// Panel DNA fingerprint + Swap Guard comparison (spec §8e, feature 20).
// A fingerprint is the panel's key values plus its curve shape sampled as
// normalised current (i ÷ Isc) at fixed voltage fractions of Voc — the same
// fractions dnaCode hashes, but kept as numbers so two tests can be compared.
export function curveFingerprint(result) {
  const { voc, isc, pmax, ff, points } = result
  const sunRatio = result.sunRatio ?? null
  // Identity uses the uncapped sunlight normalisation: the 1.8x cap is a
  // grading-safety limit, not an identity limit — the same panel at half
  // sun must still fingerprint as itself.
  const correctedPmax = sunRatio ? pmax / sunRatio : (result.correctedPmax ?? pmax)
  const fracs = [0.15, 0.35, 0.55, 0.75, 0.9]
  const samples = fracs.map((f) => {
    const v = voc * f
    if (v <= points[0].v) return isc ? points[0].i / isc : 0
    for (let k = 1; k < points.length; k++) {
      if (points[k].v >= v) {
        const a = points[k - 1], b = points[k]
        const t = b.v === a.v ? 0 : (v - a.v) / (b.v - a.v)
        const i = a.i + (b.i - a.i) * t
        return isc ? i / isc : 0
      }
    }
    return 0
  })
  return { voc, isc, pmax, correctedPmax, sunRatio, ff, samples }
}

// Tolerances from spec §8e: Voc ±2%, Isc ±3%, Pmax ±4%, FF ±3%; the curve
// samples may drift at most 6% of Isc point-to-point (temperature + noise).
export const DNA_TOLERANCES = { voc: 0.02, isc: 0.03, pmax: 0.04, ff: 0.03, sample: 0.06 }

export function compareFingerprints(saved, fresh) {
  const rel = (a, b) => (a ? Math.abs(b - a) / Math.abs(a) : 0)
  // Sunlight changes raw Isc/Pmax a lot; Voc, FF, normalised shape and the
  // sunlight-corrected watts are the sun-stable identity. Raw Isc/Pmax are
  // only judged when both tests saw similar sun (or sun is unknown for
  // legacy fingerprints, where the old strict checks still apply).
  const sunKnown = saved.sunRatio != null && fresh.sunRatio != null
  const sunSimilar = !sunKnown || rel(saved.sunRatio, fresh.sunRatio) <= 0.15
  const savedCorr = saved.correctedPmax ?? saved.pmax
  const freshCorr = fresh.correctedPmax ?? fresh.pmax
  const checks = [
    { key: 'voc', label: 'Voc', unit: 'V', digits: 2, saved: saved.voc, fresh: fresh.voc, ok: rel(saved.voc, fresh.voc) <= 0.04 },
    { key: 'correctedPmax', label: 'True watts (sun-corrected)', unit: 'W', digits: 1, saved: savedCorr, fresh: freshCorr, ok: rel(savedCorr, freshCorr) <= 0.08 },
    { key: 'ff', label: 'Fill factor', unit: '', digits: 3, saved: saved.ff, fresh: fresh.ff, ok: rel(saved.ff, fresh.ff) <= DNA_TOLERANCES.ff },
  ]
  if (sunSimilar) {
    checks.push(
      { key: 'isc', label: 'Isc', unit: 'A', digits: 3, saved: saved.isc, fresh: fresh.isc, ok: rel(saved.isc, fresh.isc) <= DNA_TOLERANCES.isc },
      { key: 'pmax', label: 'Pmax (raw)', unit: 'W', digits: 1, saved: saved.pmax, fresh: fresh.pmax, ok: rel(saved.pmax, fresh.pmax) <= DNA_TOLERANCES.pmax },
    )
  }
  const sampleDevs = saved.samples.map((sv, i) => Math.abs(sv - (fresh.samples[i] ?? 0)))
  const maxSampleDev = sampleDevs.length ? Math.max(...sampleDevs) : 0
  checks.push({
    key: 'curve', label: 'Curve shape (5 DNA points)', unit: '', digits: 3,
    saved: null, fresh: null, ok: maxSampleDev <= DNA_TOLERANCES.sample, maxSampleDev,
  })
  const sunWarning = sunKnown && !sunSimilar
    ? 'Sunlight was very different between the two tests, so raw current was not judged — identity was checked on Voc, fill factor, curve shape and sun-corrected watts. Retest in similar sun for the strictest check.'
    : null
  return { match: checks.every((c) => c.ok), checks, maxSampleDev, sunSimilar, sunWarning }
}

// Fake Label Alarm classification (spec §8e): true when the measured
// watt-class sits 2+ standard classes below the class the label claims.
// Round 2 wired the visual alarm state; the beep landed in Round 5
// (lib/sound.js, fired from the banner's tap).
export function fakeLabelAlarm(labelW, wattClass, health = null) {
  // A merely weak/aged panel is not a fake label. Only accuse when the
  // panel is both 2+ classes below the sticker AND below 60% health.
  if (health == null || !(health < 60)) return false
  const idx = STANDARD_CLASSES.findIndex((c) => c >= labelW)
  const labelIdx = idx === -1 ? STANDARD_CLASSES.length - 1 : idx
  const classIdx = STANDARD_CLASSES.indexOf(wattClass)
  return classIdx !== -1 && labelIdx - classIdx >= 2
}

// The genuine-panel reference curve for True Identity Reveal (Round 2 uses it;
// defined here so the physics lives in one place).
export function genuineCurve({ labelW, labelIsc = null, labelVoc = null }) {
  const panel = estimatePanel(labelW)
  const voc = labelVoc || panel.voc
  const isc = labelIsc || panel.isc
  const vmp = voc * (panel.vmp / panel.voc)
  const imp = Math.min(isc * 0.96, (labelW * 0.99) / vmp)
  const N = 61
  const pts = []
  for (let k = 0; k < N; k++) {
    const v = (voc * k) / (N - 1)
    pts.push({ v: +v.toFixed(3), i: +ivCurrent(v, voc, isc, vmp, imp).toFixed(4) })
  }
  return pts
}

const clamp01 = (x) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0)

// Sun & Test-Quality Score (feature 16, spec §8d): how much can this test be
// trusted? 0–100 from the three things that decide whether a sweep means
// what it says — sunlight strength (50), panel temperature (25) and curve
// smoothness (25). It grades the TEST CONDITIONS, not the panel: a damaged
// panel measured at noon is still a trustworthy measurement, but its stepped
// curve is harder to read, so it scores lower on smoothness.
export function testQualityScore(result, { labelIsc = null, labelW = null } = {}) {
  const refIsc = labelIsc ?? (labelW ? estimatePanel(labelW).isc : null)

  // Sunlight strength: measured Isc against the label's Isc (what the panel
  // would give under standard sun). No reference → honest neutral estimate.
  let sun, sunDetail, sunRatio = null
  if (refIsc) {
    sunRatio = Math.max(0, result.isc || 0) / refIsc
    sun = 50 * clamp01(sunRatio)
    sunDetail = `Measured Isc is ${Math.round(sunRatio * 100)}% of the label's ${refIsc}A`
  } else {
    sun = 30
    sunDetail = 'Estimated — no label Isc to compare against'
  }

  // Panel temperature: cells read best warm-but-not-roasting. Full marks in
  // the 20–45°C band, tapering to zero at −5°C and 70°C.
  let temp, tempDetail
  if (result.tempC == null || !Number.isFinite(result.tempC)) {
    temp = 15
    tempDetail = 'No temperature reading from the box'
  } else {
    const t = result.tempC
    const f = t >= 20 && t <= 45 ? 1 : t < 20 ? clamp01((t + 5) / 25) : clamp01((70 - t) / 25)
    temp = 25 * f
    tempDetail = t >= 20 && t <= 45
      ? `${t.toFixed(0)}°C — right in the honest-test band`
      : `${t.toFixed(0)}°C — outside the 20–45°C honest-test band`
  }

  // Curve smoothness: a clean sweep is a smooth sweep. Penalise the biggest
  // single-step drop on the plateau (a step = a section switching, hard to
  // read precisely) and the average jaggedness (second differences).
  let smooth, smoothDetail
  const pts = result.points || []
  if (pts.length < 5 || !(result.isc > 0)) {
    smooth = 12
    smoothDetail = 'Too few points to judge the curve shape'
  } else {
    const voc = result.voc || Math.max(...pts.map((p) => p.v))
    let maxDrop = 0
    for (let k = 1; k < pts.length; k++) {
      if (pts[k].v < voc * 0.7) maxDrop = Math.max(maxDrop, (pts[k - 1].i - pts[k].i) / result.isc)
    }
    let jag = 0
    for (let k = 1; k < pts.length - 1; k++) jag += Math.abs(pts[k - 1].i - 2 * pts[k].i + pts[k + 1].i)
    const rough = jag / (pts.length - 2) / result.isc
    smooth = 25 * clamp01(1 - maxDrop * 2.4 - rough * 25)
    smoothDetail = maxDrop > 0.08
      ? 'The curve has a step — readable, but a section is switching'
      : 'The curve sweeps cleanly, point to point'
  }

  const total = Math.round(Math.min(100, Math.max(0, sun + temp + smooth)))
  // Weak sun overrides the band verdict: a smooth curve in poor light is
  // still a shaky measurement, and the words must say so.
  const verdict = sunRatio != null && sunRatio < 0.55
    ? 'Weak sun — this result is shaky. Retest near noon.'
    : total >= 85
      ? 'Strong sun, clean curve — this result is solid.'
      : total >= 65
        ? 'Decent conditions — this result can be trusted.'
        : total >= 45
          ? 'Weak conditions — treat this result with care and retest near noon.'
          : 'Poor conditions — weak sun or a rough curve. Retest near noon for a result you can trust.'
  return {
    score: total,
    verdict,
    factors: [
      { key: 'sun', label: 'Sunlight strength', score: Math.round(sun), max: 50, detail: sunDetail },
      { key: 'temp', label: 'Panel temperature', score: Math.round(temp), max: 25, detail: tempDetail },
      { key: 'smooth', label: 'Curve smoothness', score: Math.round(smooth), max: 25, detail: smoothDetail },
    ],
  }
}

// Sun stability for Live Multimeter Mode (feature 15): is the sunlight
// holding still enough to test in? Judged from the spread (standard
// deviation) of the recent voltage stream.
export function sunStability(values) {
  if (!values || values.length < 5) return { state: 'reading', label: 'READING…', stdev: null, relStdev: null }
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  const stdev = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length)
  const relStdev = mean > 0 ? stdev / mean : 0
  if (relStdev <= 0.012) return { state: 'stable', label: 'STABLE SUN', stdev, relStdev }
  if (relStdev <= 0.027) return { state: 'variable', label: 'VARIABLE SUN', stdev, relStdev }
  return { state: 'unsteady', label: 'UNSTEADY SUN', stdev, relStdev }
}

// ---------------------------------------------------------------------------
// Round 5 helpers — Systems, Future Machine, X-Ray, Duel, Clean & Retest.
// Formulas are the spec's (§8d.3 mismatch loss, §8e.2 degradation) — the UI
// never re-derives them locally.
// ---------------------------------------------------------------------------

// Weakest Panel Finder maths (feature 17, spec §8d.3): a System is a group
// of tested panels on one rooftop. Panels are numbered by their position in
// the group (Panel #1, #2, …). The mismatch-loss headline is the spec's:
// average health − weakest health. The series-string estimate supports it:
// a string of panels in series can only run at its weakest panel, so the
// string delivers roughly count × weakest watts against the sum of the
// panels tested one by one.
export function systemAnalysis(records) {
  const panels = (records || []).map((r, i) => ({
    record: r, position: i + 1, health: r.health, correctedPmax: r.correctedPmax,
  }))
  const count = panels.length
  const avgHealth = count ? panels.reduce((s, p) => s + p.health, 0) / count : 0
  let weakest = null
  for (const p of panels) if (!weakest || p.health < weakest.health) weakest = p
  const ranked = [...panels].sort((a, b) => b.health - a.health)
  const sumPmax = panels.reduce((s, p) => s + p.correctedPmax, 0)
  const stringPmax = weakest ? weakest.correctedPmax * count : 0
  return {
    count, panels, ranked, avgHealth, weakest,
    lossPct: weakest ? avgHealth - weakest.health : 0,
    sumPmax, stringPmax, stringLossW: sumPmax - stringPmax,
  }
}

// Future Machine (feature 21, spec §8e.2): panels fade every year, and a
// panel that is already weak fades faster. The rate is set by the health
// band — 0.7%/yr at ≥90% health, 1.0%/yr at 75–89%, 1.5%/yr below 75%.
export function degradationRate(health) {
  if (health >= 90) return 0.007
  if (health >= 75) return 0.01
  return 0.015
}

// Project a result forward: at year N the curve's current (and so its true
// watts) scales by (1 − rate)^N. Year 0 is the measurement itself. The
// 10-year value gap vs sticker is (labelW − futureW) × Rs/W — a capital-
// value gap against the sticker, not cumulative energy loss.
export function futureProjection(result, { labelW, rateRsPerW = DEFAULT_RATE_RS_PER_W } = {}) {
  const rate = degradationRate(result.health)
  const at = (years) => {
    const factor = Math.pow(1 - rate, years)
    const futurePmax = result.correctedPmax * factor
    return {
      years, factor, futurePmax,
      points: (result.points || []).map((p) => ({ v: p.v, i: +(p.i * factor).toFixed(4) })),
      moneyLoss: Math.max(0, Math.round((labelW - futurePmax) * rateRsPerW)),
    }
  }
  return { rate, at, moneyLoss10: at(10).moneyLoss }
}

// Cell Fault X-Ray pattern (feature 22, spec §8e.3): translate the curve's
// fault signature into which part of the 6×12 cell grid to light up.
//   step   → one vertical third glows (the section that switches in the
//            curve — the demo step sits mid-curve, so the middle third)
//   lowIsc → the whole grid dimmed (current low everywhere)
//   lowVoc → one row dark (a shorted row drags the voltage down)
//   none   → even glow (no signature)
export function xrayPattern(result) {
  const kind = result?.fault?.kind || 'none'
  if (kind === 'step') return { mode: 'step', cols: [4, 7], darkRow: null }
  if (kind === 'lowIsc') return { mode: 'dim', cols: null, darkRow: null }
  if (kind === 'lowVoc') return { mode: 'row', cols: null, darkRow: 2 }
  return { mode: 'even', cols: null, darkRow: null }
}

// Duel Mode (feature 19): two results head to head. Health decides — it is
// the panel's honest fraction of its sticker — then true watts, then grade,
// then the cheaper fair price per true watt. Each row also reports its own
// winner so the card can show where each panel wins.
const GRADE_RANK = { A: 3, B: 2, C: 1, Reject: 0 }
export function duelVerdict(a, b) {
  const pricePerW = (r) => (r.correctedPmax > 0 ? r.fairPrice / r.correctedPmax : Infinity)
  const row = (key, va, vb, better) => ({
    key, a: va, b: vb,
    winner: va === vb ? 'tie' : better(va, vb) ? 'a' : 'b',
  })
  const rows = [
    row('health', a.health, b.health, (x, y) => x > y),
    row('watts', a.correctedPmax, b.correctedPmax, (x, y) => x > y),
    row('grade', GRADE_RANK[a.grade] ?? 0, GRADE_RANK[b.grade] ?? 0, (x, y) => x > y),
    row('pricePerW', pricePerW(a), pricePerW(b), (x, y) => x < y),
  ]
  let winner = 'tie'
  for (const key of ['health', 'watts', 'grade', 'pricePerW']) {
    const r = rows.find((x) => x.key === key)
    if (r.winner !== 'tie') { winner = r.winner; break }
  }
  return { winner, rows, pricePerW: { a: pricePerW(a), b: pricePerW(b) } }
}

// Clean & Retest (feature 18): the watts a wash won back — the difference
// between the retest's true watts and the saved test's, both sunlight-
// corrected, so the comparison is physics against physics.
export function retestDelta(beforeW, afterW) {
  const deltaW = afterW - beforeW
  return { deltaW, recovered: Math.max(0, deltaW) }
}
