# PowerGrade App — Deploy Notes

The complete app: all 25 spec features plus the Round 7 ULTRA 3D layer.
Stack: React 18 + Vite 5 + Tailwind 3 + Framer Motion, with three.js /
@react-three/fiber behind a lazy chunk for the Home 3D panel only.

## Run it

```bash
npm install
npm run dev        # dev server on http://localhost:5173 (bound to LAN too)
```

Production:

```bash
npm run build      # outputs dist/
npm run preview    # serves dist/ locally on http://localhost:4173
```

`dist/` is a fully static bundle — any static host works (Netlify, Vercel,
GitHub Pages, a Raspberry Pi, the tester box itself). No backend, no
accounts, no environment variables. Test history lives in the phone's
localStorage (`powergrade.history.v1`, `powergrade.systems.v1`).

**One hosting rule that matters:** if you will ever connect the real
tester box, serve the app over plain **HTTP** on the local network (see
the mixed-content note below). For demo-only use, HTTPS hosting is fine —
Demo Mode carries the whole app.

## ESP32 contract reminder

The app expects the tester box to serve, on its own Wi-Fi AP:

```
GET http://192.168.4.1/api/sweep
→ { "voc": 38.5, "isc": 9.14, "tempC": 41.0,
    "points": [ { "v": 0.0, "i": 9.14 }, … ] }
```

- `points` is the one hard requirement (≥2 points, finite non-negative
  numbers, any order — the app sorts and validates). `voc`/`isc` are
  derived from the points when the box omits them; `tempC` may be null.
- The fetch has a 4-second timeout. Any failure — box off, wrong network,
  bad payload — flips the app honestly to Demo Mode with the reason shown,
  never to a dead error screen and never to a fake "connected" state.
- The §3 contract has **no live endpoint**, so Live Multimeter Mode polls
  this same sweep endpoint about once a second (live V = sweep Voc,
  temperature = tempC). If the firmware later grows a real live endpoint,
  only `src/lib/engine.js` needs to change.

## HTTPS mixed-content note

Browsers block an HTTPS page from fetching `http://192.168.4.1` (mixed
content), and no app-side code can override that. Consequences:

- App served over **HTTPS** → the box fetch is blocked → the app says so
  and runs in Demo Mode. Everything except the physical box still works.
- App served over **local HTTP** (e.g. `npm run preview` on a laptop on
  the same network, or a static server on the box's own network) → the
  box connects normally.

## Honest limitations

- **ESP32 path is mock-verified only.** No physical tester box existed in
  the build environment; the live path is verified against recorded §3
  payloads and a stubbed fetch (connect → sweep → box dies mid-session →
  honest Demo fallback). First contact with real hardware may still
  surface firmware quirks — the app's fallback keeps it usable meanwhile.
- **Sticker Scan OCR loads from a CDN.** tesseract.js v5 is fetched
  lazily on first use (its wasm core is ~44 MB — too heavy to bundle).
  Fully offline, the scan falls back to paste-the-sticker-text parsing or
  manual entry, and the app says so on screen.
- **Urdu Voice Verdict depends on the device.** The Urdu text is always
  generated correctly, but it is only *spoken* in Urdu if the phone has an
  Urdu voice installed; otherwise the default voice reads it and the app
  shows a small-print note saying exactly that.
- **3D hero verification.** The Three.js panel is build-verified and was
  render-verified headlessly (Chromium + SwiftShader): it draws, tilts
  with the pointer and sweeps sunlight on schedule. Device-orientation
  tilt only engages where the browser delivers orientation events without
  a permission prompt; everywhere else pointer + idle sway carry it.
  Where WebGL is missing entirely, the card falls back to the flat panel
  graphic — the app never shows a broken canvas.
- **Not a lab certificate.** The app's own honest line stands: electrically
  invisible cracks can be missed, and PowerGrade results are a field
  verdict, not a laboratory certification.

## Fix round — 11 Dec 2026 (pre-hackathon audit fixes)

- **Low-sun gate:** if measured Isc is under 55% of label Isc, the app
  refuses to grade ("Too little sun to grade — raw peak only"); no grade,
  fair price or savings are claimed. Sunlight correction is capped at
  1.8x and health display at 100%.
- **Demo honesty:** seed/demo records carry `demo:true`/`source:'demo'`,
  show DEMO DATA chips, and never count toward Total Money Saved.
  Repeat identical demo saves are deduped.
- **Real sweeps persist:** ESP32 records store their actual points;
  reopening shows the measured curve with identical numbers.
- **Swap Guard** normalises sunlight (Voc/FF/shape/sun-corrected watts);
  raw Isc/Pmax only judged in similar sun, with a warning otherwise.
- **Fake Label Alarm** now also requires health < 60% — a weak panel
  alone no longer triggers it.
- **HTTPS:** the app detects an HTTPS page and explains the mixed-content
  block up front; open the local HTTP copy to use the box.
- **Offline:** manifest + service worker cache the app after one load
  (box IP never cached). Fonts still load from Google Fonts on first
  load and are then cached by the service worker; OCR still needs its
  one-time CDN download.
- Input validation, storage-error banners, corrected-curve chart
  (peak matches headline), one-decimal health ring, contrast-safe
  navy/red/sky buttons, Live chart/temp honesty, QR wording
  ("Scan = the test summary").
