import React, { lazy, Suspense, useEffect, useRef, useState } from 'react'

// Round 7 — ULTRA 3D hero for the Home telemetry card.
//
// This wrapper is deliberately light: it imports no three.js code, so it can
// sit in the main bundle. The real scene (three + @react-three/fiber) lives
// in Panel3DScene.jsx behind a React.lazy boundary — its chunk loads only
// when Home renders, and no other screen pays for it.
//
// Fallbacks, in order:
//   1. While the 3D chunk loads → the Round 1 CSS panel graphic.
//   2. WebGL unavailable (or the scene throws) → the same CSS graphic,
//      permanently. The card never renders blank or broken.
//
// Performance guards: pixel ratio capped at 2 (in the scene), rendering
// paused while the card is off-screen or the tab is hidden, and the canvas
// itself is pointer-events-none — tilt input is read on this wrapper div,
// so page scrolling over the card is never trapped.

const Panel3DScene = lazy(() => import('./Panel3DScene.jsx'))

function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch {
    return false
  }
}

class SceneBoundary extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function CssPanel() {
  return (
    <div className="absolute inset-0" aria-hidden="true">
      <div className="panel-cells absolute inset-0" />
      <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-white/25" />
    </div>
  )
}

export default function Panel3D() {
  const wrapRef = useRef(null)
  const tiltRef = useRef({ x: 0, y: 0, source: null, at: 0 })
  const [webgl] = useState(webglAvailable)
  const [active, setActive] = useState(true)

  // Pause rendering when the card scrolls off-screen or the tab hides.
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return undefined
    let visible = true
    const apply = () => setActive(visible && !document.hidden)
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; apply() }, { threshold: 0.05 })
    io.observe(el)
    document.addEventListener('visibilitychange', apply)
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', apply) }
  }, [])

  // Device orientation: used only if events actually arrive with real
  // values (iOS needs a permission tap we never ask for — if the browser
  // stays silent, pointer + idle sway carry the motion, by design).
  useEffect(() => {
    if (!window.DeviceOrientationEvent) return undefined
    const onOrient = (e) => {
      if (e.gamma == null || e.beta == null) return
      const clamp = (v) => Math.max(-1, Math.min(1, v))
      tiltRef.current = {
        x: clamp(e.gamma / 28),
        y: clamp((e.beta - 42) / 28),
        source: 'orientation',
        at: performance.now(),
      }
    }
    window.addEventListener('deviceorientation', onOrient)
    return () => window.removeEventListener('deviceorientation', onOrient)
  }, [])

  const onPointerMove = (e) => {
    const r = wrapRef.current?.getBoundingClientRect()
    if (!r || !r.width || !r.height) return
    tiltRef.current = {
      x: ((e.clientX - r.left) / r.width) * 2 - 1,
      y: ((e.clientY - r.top) / r.height) * 2 - 1,
      source: 'pointer',
      at: performance.now(),
    }
  }
  const onPointerLeave = () => {
    if (tiltRef.current.source === 'pointer') tiltRef.current = { x: 0, y: 0, source: null, at: 0 }
  }

  return (
    <div
      ref={wrapRef}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className="panel-graphic relative h-28 rounded-2xl mt-4 overflow-hidden"
      role="img"
      aria-label="3D solar panel"
    >
      {webgl ? (
        <SceneBoundary fallback={<CssPanel />}>
          <Suspense fallback={<CssPanel />}>
            <Panel3DScene tiltRef={tiltRef} active={active} />
          </Suspense>
        </SceneBoundary>
      ) : (
        <CssPanel />
      )}
      {/* gloss, matching the old graphic's light, above the canvas */}
      <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/5 to-white/15 pointer-events-none" />
    </div>
  )
}
