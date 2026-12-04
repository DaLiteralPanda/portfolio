import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'

export const MAX_DPR = 2

/** Adaptive resolution: step the DPR down when frames run long, back up when there's headroom. */
export default function AdaptiveDpr({ max = MAX_DPR }: { max?: number }) {
  const setDpr = useThree((s) => s.setDpr)
  const a = useRef({ t: 0, n: 0, dpr: Math.min(window.devicePixelRatio || 1, max) })
  useFrame((_, dt) => {
    const s = a.current
    s.t += dt
    s.n++
    if (s.t < 1) return
    const avg = s.t / s.n
    const top = Math.min(window.devicePixelRatio || 1, max)
    if (avg > 1 / 45 && s.dpr > 0.75) s.dpr = Math.max(0.75, s.dpr - 0.25)
    else if (avg < 1 / 58 && s.dpr < top) s.dpr = Math.min(top, s.dpr + 0.25)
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
