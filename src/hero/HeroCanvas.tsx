import { useEffect, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import AdaptiveDpr from '../lib/AdaptiveDpr'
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
      {still ? <InvalidateOnInput /> : <AdaptiveDpr max={MAX_DPR} />}
      <Ocean still={still} />
      <BeachProps still={still} />
      <BottleTrack still={still} />
      <Sunset still={still} />
    </Canvas>
  )
}
