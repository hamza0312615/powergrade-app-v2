import React, { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame } from '@react-three/fiber'

// Round 7 — the real 3D solar panel (loaded lazily by Panel3D.jsx; this
// module is the only place three.js enters the app, so it lands in its
// own chunk). Solar Theme law holds in 3D too: deep solar-cell navy cells,
// silver frame, and the only warm light is the amber sunlight sweep.
//
// The panel lies almost flat, product-shot style, so its foreshortened
// rectangle fills the wide, short telemetry graphic. Pointer (or device
// orientation, when the browser offers it) yaws/pitches it gently; when
// input goes quiet it falls back to a slow idle sway. An amber sheen and a
// matching amber point light sweep across the cells every few seconds.

// ——— canvas textures (no image assets to ship) ———

function makeCellTexture() {
  const W = 1024, H = 640
  const cv = document.createElement('canvas')
  cv.width = W; cv.height = H
  const g = cv.getContext('2d')
  g.fillStyle = '#0A2A4D' // the dark gap between cells
  g.fillRect(0, 0, W, H)
  const cols = 6, rows = 4, gap = 10, m = 14
  const cw = (W - m * 2 - gap * (cols - 1)) / cols
  const ch = (H - m * 2 - gap * (rows - 1)) / rows
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = m + c * (cw + gap)
      const y = m + r * (ch + gap)
      const grad = g.createLinearGradient(0, y, 0, y + ch)
      grad.addColorStop(0, '#1E5F9E')
      grad.addColorStop(0.55, '#14467C')
      grad.addColorStop(1, '#123E6B')
      g.fillStyle = grad
      g.beginPath()
      g.roundRect(x, y, cw, ch, 10)
      g.fill()
      g.strokeStyle = 'rgba(255,255,255,0.28)'
      g.lineWidth = 1.5
      g.stroke()
      // two busbars per cell
      g.fillStyle = 'rgba(235,242,248,0.55)'
      g.fillRect(x + cw / 3 - 1.5, y + 5, 3, ch - 10)
      g.fillRect(x + (2 * cw) / 3 - 1.5, y + 5, 3, ch - 10)
    }
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function makeSheenTexture() {
  const cv = document.createElement('canvas')
  cv.width = 256; cv.height = 64
  const g = cv.getContext('2d')
  const grad = g.createLinearGradient(0, 0, 256, 0)
  grad.addColorStop(0, 'rgba(255,190,80,0)')
  grad.addColorStop(0.5, 'rgba(255,205,100,0.85)')
  grad.addColorStop(1, 'rgba(255,190,80,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 64)
  return new THREE.CanvasTexture(cv)
}

function makeShadowTexture() {
  const cv = document.createElement('canvas')
  cv.width = 256; cv.height = 256
  const g = cv.getContext('2d')
  const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128)
  grad.addColorStop(0, 'rgba(5,22,42,0.55)')
  grad.addColorStop(0.65, 'rgba(5,22,42,0.28)')
  grad.addColorStop(1, 'rgba(5,22,42,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)
  return new THREE.CanvasTexture(cv)
}

// ——— scene pieces ———

function PanelRig({ tiltRef }) {
  const group = useRef()
  const sheen = useRef()
  const sunLight = useRef()
  const cellTex = useMemo(makeCellTexture, [])
  const sheenTex = useMemo(makeSheenTexture, [])
  const shadowTex = useMemo(makeShadowTexture, [])
  const flat = useMemo(() => {
    const geo = new THREE.PlaneGeometry(3.3, 2.05)
    geo.rotateX(-Math.PI / 2)
    return geo
  }, [])
  const sheenGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1.5, 2.5)
    geo.rotateX(-Math.PI / 2)
    return geo
  }, [])
  const shadowGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(4.3, 3.0)
    geo.rotateX(-Math.PI / 2)
    return geo
  }, [])

  useFrame((state, delta) => {
    const grp = group.current
    if (!grp) return
    const t = state.clock.elapsedTime
    const tilt = tiltRef.current
    const fresh = tilt.source && performance.now() - tilt.at < 2500
    let targetY = fresh ? tilt.x * 0.32 : Math.sin(t * 0.55) * 0.05
    let targetX = fresh ? tilt.y * 0.1 : Math.sin(t * 0.4) * 0.025
    grp.rotation.y = THREE.MathUtils.damp(grp.rotation.y, targetY, 6, delta)
    grp.rotation.x = THREE.MathUtils.damp(grp.rotation.x, targetX, 6, delta)

    // sunlight sweep: crosses the cells, rests, crosses again
    const phase = (t % 4.4) / 4.4
    const sweepT = THREE.MathUtils.clamp((phase - 0.04) / 0.56, 0, 1)
    const eased = sweepT * sweepT * (3 - 2 * sweepT)
    const envelope = Math.pow(Math.sin(Math.PI * sweepT), 1.4)
    const sx = -2.9 + 5.8 * eased
    if (sheen.current) {
      sheen.current.position.x = sx
      sheen.current.material.opacity = envelope * 0.5
    }
    if (sunLight.current) {
      sunLight.current.position.x = sx
      sunLight.current.intensity = envelope * 7
    }
  })

  return (
    <>
      {/* soft contact shadow under the slab */}
      <mesh geometry={shadowGeo} position={[0, -0.07, 0.08]}>
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} />
      </mesh>
      <group ref={group}>
        {/* aluminium frame */}
        <mesh position={[0, -0.012, 0]}>
          <boxGeometry args={[3.46, 0.075, 2.21]} />
          <meshStandardMaterial color="#C9D1DB" metalness={0.55} roughness={0.42} />
        </mesh>
        {/* panel body */}
        <mesh position={[0, 0.012, 0]}>
          <boxGeometry args={[3.34, 0.05, 2.09]} />
          <meshStandardMaterial color="#0E3358" metalness={0.1} roughness={0.6} />
        </mesh>
        {/* the cells */}
        <mesh geometry={flat} position={[0, 0.04, 0]}>
          <meshStandardMaterial map={cellTex} metalness={0.22} roughness={0.38} />
        </mesh>
        {/* amber sunlight sheen, sweeping */}
        <mesh ref={sheen} geometry={sheenGeo} position={[-2.9, 0.055, 0]} rotation={[0, 0.45, 0]}>
          <meshBasicMaterial map={sheenTex} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      </group>
      <hemisphereLight args={['#FFF3D6', '#14467C', 0.55]} />
      <directionalLight position={[2.5, 4, 2]} intensity={1.15} color="#FFF1D6" />
      <pointLight ref={sunLight} position={[-2.9, 1.1, 0.4]} intensity={0} distance={7} decay={1.5} color="#FFB300" />
    </>
  )
}

export default function Panel3DScene({ tiltRef, active }) {
  return (
    <Canvas
      dpr={[1, 2]}
      frameloop={active ? 'always' : 'never'}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      camera={{ position: [0, 1.55, 2.55], fov: 36 }}
      onCreated={({ camera }) => camera.lookAt(0, 0, 0)}
      style={{ pointerEvents: 'none' }}
    >
      <PanelRig tiltRef={tiltRef} />
    </Canvas>
  )
}
