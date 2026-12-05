import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'

export const MAX_DPR = 2

const WARMUP = 0.5 // s of frames ignored after the loop starts or resumes
const SPIKE = 0.1 // a frame longer than this is a one-off hitch (or a resume), not sustained load
const COOLDOWN = 3 // s between resolution changes: each one reallocates the drawing buffer

/**
 * Adaptive resolution: step the DPR down when frames run long, back up when there's headroom.
 * Changing the DPR reallocates the canvas, which is itself a long frame, so it only reacts to
 * sustained load: single spikes (shader compiles, a loop resuming from 'never') are ignored,
 * stepping down needs two slow windows in a row, and changes are at least COOLDOWN apart.
 */
export default function AdaptiveDpr({ max = MAX_DPR }: { max?: number }) {
  const setDpr = useThree((s) => s.setDpr)
  const a = useRef({ t: 0, n: 0, warm: 0, slow: 0, since: COOLDOWN, dpr: Math.min(window.devicePixelRatio || 1, max) })
  useFrame((_, dt) => {
    const s = a.current
    if (dt > SPIKE) {
      // a hitch or a resumed loop: restart the measurement instead of counting it
      s.t = 0
      s.n = 0
      s.warm = 0
      return
    }
    s.since += dt
    if (s.warm < WARMUP) {
      s.warm += dt
      return
    }
    s.t += dt
    s.n++
    if (s.t < 1) return
    const avg = s.t / s.n
    s.t = 0
    s.n = 0
    const top = Math.min(window.devicePixelRatio || 1, max)
    let next = s.dpr
    if (avg > 1 / 45) {
      s.slow++
      if (s.slow >= 2 && s.dpr > 0.75) next = Math.max(0.75, s.dpr - 0.25)
    } else {
      s.slow = 0
      if (avg < 1 / 58 && s.dpr < top) next = Math.min(top, s.dpr + 0.25)
    }
    if (next === s.dpr || s.since < COOLDOWN) return
    s.dpr = next
    s.slow = 0
    s.since = 0
    setDpr(next)
  })
  return null
}
