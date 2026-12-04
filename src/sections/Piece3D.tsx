import { useEffect, useRef, useState, type ReactNode } from 'react'
import { hasWebGL, useReducedMotion } from '../lib/hooks'

/**
 * A 3D version of a project graphic, drawn by the shared pieces canvas into this box.
 * Falls back to the 2D graphic for reduced motion and no WebGL.
 */
export default function Piece3D(props: {
  id: 'auc' | 'retrieval' | 'scraper'
  head: [string, string?]
  height: number
  fallback: ReactNode
}) {
  const still = useReducedMotion()
  const [gl] = useState(hasWebGL)
  const enabled = gl && !still
  const stage = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!enabled) return
    let alive = true
    let off: (() => void) | undefined
    import('../projects3d/engine').then((m) => {
      if (alive && stage.current) off = m.register(props.id, stage.current)
    })
    return () => {
      alive = false
      off?.()
    }
  }, [enabled, props.id])

  if (!enabled) return <>{props.fallback}</>
  return (
    <div className="viz viz--3d">
      <div className="viz__head">
        <span>{props.head[0]}</span>
        {props.head[1] && <span className="mono">{props.head[1]}</span>}
      </div>
      <div ref={stage} className="viz3d-stage" style={{ height: props.height }} />
    </div>
  )
}
