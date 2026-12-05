import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import { useMedia } from '../lib/hooks'
import { HANDOFF_EASE } from '../lib/pointer'
import CanvasBoundary from '../hero/CanvasBoundary'
import { DEPTH, dive } from './state'

const DiveCanvas = lazy(() => import('./DiveCanvas'))

/**
 * The scroll dive: a pinned dot-cloud canvas under the page, with the project panels
 * scrolling over it. Scroll progress through this section maps straight to camera depth.
 */
export default function Dive({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const depthRef = useRef<HTMLSpanElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const narrow = useMedia('(max-width: 760px)')
  dive.narrow = narrow

  useEffect(() => {
    // run the loop from half a screen before it's on screen, so it's warm when it appears
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0, rootMargin: '50% 0px' })
    io.observe(ref.current!)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    const el = ref.current!
    let range = 1
    let top = 0
    const measure = () => {
      const vh = window.innerHeight
      const r = el.getBoundingClientRect()
      top = r.top + window.scrollY
      range = Math.max(1, r.height - vh)
      el.querySelectorAll<HTMLElement>('[data-dive-panel]').forEach((p, i) => {
        if (i > 2) return
        const pr = (p.firstElementChild ?? p).getBoundingClientRect()
        dive.panelP[i] = Math.min(1, Math.max(0, (pr.top - r.top + pr.height / 2 - vh / 2) / range))
      })
      on()
    }
    // project text: fade + small rise as each line reaches the reading area, tied to scroll so it reverses
    const lines = Array.from(el.querySelectorAll<HTMLElement>('.project--dive > *'))
    const on = () => {
      const vh = window.innerHeight
      for (const ln of lines) {
        const first = ln.previousElementSibling === null // the title leads, the rest follow a little later
        const r = ln.getBoundingClientRect()
        const t = Math.min(1, Math.max(0, (vh * (first ? 0.95 : 0.88) - r.top) / (vh * 0.22)))
        const e = t * t * (3 - 2 * t)
        ln.style.opacity = String(e)
        ln.style.transform = e < 1 ? `translateY(${(1 - e) * 24}px)` : ''
      }
      const p = Math.min(1, Math.max(0, (window.scrollY - top) / range))
      dive.progress = p
      // the stage pins over the still-pinned hero; crossfade in over the first 15% of a viewport
      // (phones: a quicker 7%, so the dive is fully in before the beach fades out behind it)
      fadeTarget = Math.min(1, Math.max(0, (window.scrollY - top) / ((narrow ? 0.07 : 0.15) * window.innerHeight)))
      if (!narrow || fadeCur < 0) {
        cancelAnimationFrame(raf)
        raf = 0
        fadeCur = fadeTarget
        setFade()
      } else if (!raf) {
        // phones: ease toward the scroll position, in step with the hero (Hero.tsx), so a quick flick still
        // plays the crossfade instead of cutting
        last = performance.now()
        raf = requestAnimationFrame(tick)
      }
      if (depthRef.current) depthRef.current.textContent = `${Math.round(p * DEPTH * 0.5)} m`
    }
    let fadeTarget = 0
    let fadeCur = -1
    let raf = 0
    let last = 0
    const setFade = () => {
      dive.pre = fadeCur
      if (stageRef.current) stageRef.current.style.opacity = String(fadeCur)
    }
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      fadeCur += (fadeTarget - fadeCur) * (1 - Math.exp(-dt * HANDOFF_EASE))
      if (Math.abs(fadeTarget - fadeCur) < 0.0005) fadeCur = fadeTarget
      setFade()
      raf = fadeCur === fadeTarget ? 0 : requestAnimationFrame(tick)
    }
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    measure()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('scroll', on)
      window.removeEventListener('resize', measure)
    }
  }, [narrow])

  return (
    <div ref={ref} className="dive">
      <div ref={stageRef} className="dive__stage" aria-hidden="true" style={{ opacity: 0 }}>
        <CanvasBoundary fallback={null}>
          <Suspense fallback={null}>
            <DiveCanvas visible={visible} narrow={narrow} />
          </Suspense>
        </CanvasBoundary>
        <span ref={depthRef} className="dive__depth mono">0 m</span>
      </div>
      <div className="dive__content">{children}</div>
    </div>
  )
}
