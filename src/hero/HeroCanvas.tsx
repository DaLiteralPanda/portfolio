import { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import Ocean from './Ocean'
import BeachProps from './BeachProps'
import BottleTrack from './BottleTrack'
import Sunset from './Sunset'

const MAX_DPR = 2

/** In reduced-motion mode the loop is on demand; re-render only on cursor or scroll input. */
function InvalidateOnInput() {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    const on = () => invalidate()
    const evs = ['pointermove', 'pointerdown', 'pointerup', 'scroll'] as const
    evs.forEach((e) => window.addEventListener(e, on, { passive: true }))
    return () => evs.forEach((e) => window.removeEventListener(e, on))
  }, [invalidate])
  return null
}

/** Adaptive resolution: step the DPR down when frames run long, back up when there's headroom. */
function AdaptiveDpr() {
  const setDpr = useThree((s) => s.setDpr)
  const a = useRef({ t: 0, n: 0, dpr: Math.min(window.devicePixelRatio || 1, MAX_DPR) })
  useFrame((_, dt) => {
    const s = a.current
    s.t += dt
    s.n++
    if (s.t < 1) return
    const avg = s.t / s.n
    if (avg > 1 / 45 && s.dpr > 0.75) s.dpr = Math.max(0.75, s.dpr - 0.25)
    else if (avg < 1 / 58 && s.dpr < Math.min(window.devicePixelRatio || 1, MAX_DPR)) s.dpr = Math.min(MAX_DPR, s.dpr + 0.25)
    else {
      s.t = 0
      s.n = 0
      return
    }
    setDpr(s.dpr)
    s.t = 0
    s.n = 0
  })
  return null
}

export default function HeroCanvas({ visible, still }: { visible: boolean; still: boolean }) {
  const [ready, setReady] = useState(false)
  return (
    <Canvas
      className={ready ? 'is-ready' : ''}
      dpr={[0.75, MAX_DPR]}
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
      frameloop={!visible ? 'never' : still ? 'demand' : 'always'}
      onCreated={({ gl }) => {
        gl.setClearColor('#000000')
        requestAnimationFrame(() => setReady(true))
      }}
    >
      {still ? <InvalidateOnInput /> : <AdaptiveDpr />}
      <Ocean still={still} />
      <BeachProps still={still} />
      <BottleTrack still={still} />
      <Sunset still={still} />
    </Canvas>
  )
}
