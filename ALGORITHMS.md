# PowerGrade Algorithms — plain words + formulas

Every number the app shows comes from these formulas (`src/lib/physics.js`,
`src/lib/engine.js`). Nothing is invented at display time.

## The curve
- **Voc** — voltage with no load (open circuit). **Isc** — current at
  near-zero voltage (short circuit).
- **Vmp / Imp** — voltage/current at the maximum-power point.
- **Pmax (raw peak)** = max over curve points of `V × I`.
- **Fill factor FF** = `Pmax / (Voc × Isc)`. Real panels: ~0.70–0.85.
  Outside 0.30–0.90 the curve is implausible (training-rig PWM sweep in
  weak light) → warning + no grade, but the box still counts as connected.
- **Curve cleaning:** sort by voltage, average duplicate voltages, enforce
  current never rises as voltage rises (isotonic averaging of neighbours).
  Removes noise spikes; every cleaned value is an average of measured
  values — no data is invented or extrapolated. Raw points are kept.

## Sunlight estimation (two sensors, fused)
- Estimator 1 (panel itself): `iscRatio = measured Isc / label Isc`.
- Estimator 2 (lux meter): `luxFraction = luxEst / 100000`
  (100,000 lux ≈ full standard sun). The lux scale is **uncalibrated**
  until compared once in real sun — marked as such in the data.
- Both present and agree within 35% relative →
  `sunlight = 0.7 × iscRatio + 0.3 × luxFraction` (confidence high/medium).
- Disagree strongly → trust the panel current for grading, flag the
  disagreement, confidence low (shading on one sensor, or lux scale wrong).
- Only one present → use it (lux-only = low confidence, uncalibrated).
- Fractions bounded 0–1.3. Below 0.55 (55% sun) → **too little sun to
  grade**: raw peak only, no grade/fair price/savings claimed.

## Expected vs actual (weather prediction)
- Temperature factor = `1 − 0.004 × max(0, tempC − 25)`, floored at 0.70
  (−0.4%/°C above 25°C; unknown temperature → factor 1, flagged).
- **Expected watts in this sunlight** =
  `labelW × min(sunlight, 1.15) × temperatureFactor`.
  Example: 100W panel, 50% sun, 45°C → 100 × 0.50 × 0.92 = **46W expected**.
- Shown as a **range** (±6% both sensors agree in strong sun; ±8% Isc-only;
  ±12–15% weak sun; ±20% disagreement or lux-only) — never fake precision.
- Result line: "Expected in this sunlight (50% sun): ~46 W (42–50 W) ·
  Measured: 44 W".

## Health, grade, money
- Sunlight-corrected watts = `Pmax × min(1.8, 1/sunlightFraction)`
  (1.8× cap is a grading-safety limit against weak-light inflation).
- **Health %** = `correctedPmax / labelW × 100` (display capped at 100).
- **Grades:** A ≥90%, B 75–89%, C 60–74%, Reject <60%. No grade in weak
  sun or implausible curve.
- **Fair price** = `round(correctedPmax) × rateRsPerW` (default Rs 95/W),
  gradable tests only. **Saved** = asking − fair price when positive.
- Spec worked example (must always hold): 250W weak panel →
  187.0W corrected, 74.8% health, Grade C, fair Rs 17,765.

## Series / shunt resistance (curve slopes)
- **Rs** ≈ `−dV/dI` near Voc (points above 85% Voc, least-squares).
  High Rs = wiring/contact/cell degradation losses near full voltage.
- **Rsh** ≈ `−dV/dI` near Isc (points below 20% Voc).
  Low Rsh = leakage/shunt paths dragging current down.
- Null when the curve lacks spread in that region — never a made-up number.

## Panel DNA + Swap Guard (identity)
- DNA code hashes only sun-stable quantities: Voc, FF, sunlight-corrected
  watts, curve shape as normalised current (i/Isc) — same panel in
  different sunlight keeps the same identity.
- Swap Guard tolerances: spec Voc ±2%, Isc ±3%, Pmax ±4%, FF ±3%.
  Implementation widens Voc to ±4% and corrected watts to ±8% because
  temperature and sunlight correction add real-world spread; FF stays ±3%,
  curve-shape samples ≤6% of Isc. Raw Isc/Pmax are judged only when both
  tests saw similar sunlight (±15%); otherwise identity rests on Voc, FF,
  normalised shape and corrected watts, with a plain-words warning.
- Borderline behaviour: a panel just inside every tolerance MATCHes; just
  outside any single one is NO-MATCH (all checks must pass) — documented
  in `scripts/check-algorithms.mjs`.

## Deliberately left alone
- Demo simulator physics (Villalva single-diode) and condition tuning —
  spec example depends on it exactly.
- Test-quality score weights, degradation rates, fault-hint thresholds —
  spec-defined, no evidence they are wrong.
- Correction cap 1.8× and weak-sun threshold 0.55 — honesty guards.
