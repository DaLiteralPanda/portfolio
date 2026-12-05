import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { LINKS } from '../content'
import { hasWebGL, useReducedMotion } from '../lib/hooks'
import { HANDOFF_EASE, heroScroll, pointer } from '../lib/pointer'
import CanvasBoundary from './CanvasBoundary'
import BottleLabel from './BottleLabel'
import { bottleHit } from './bottle'
import { RESUME_URL } from './ResumeDownload'

const HeroCanvas = lazy(() => import('./HeroCanvas'))

export default function Hero() {
  const ref = useRef<HTMLElement>(null)
  const stickyRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)
  const [gl] = useState(hasWebGL)
  const still = useReducedMotion()
  // A tall hero so scrolling drives the camera dive before the projects.
  const tall = gl && !still

  // Pointer → NDC of the sticky viewport, read by the render loops without smoothing.
  useEffect(() => {
    const el = stickyRef.current!
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1
      pointer.y = -(((e.clientY - r.top) / r.height) * 2 - 1)
      pointer.inside = e.clientY >= r.top && e.clientY <= r.bottom && e.clientX >= r.left && e.clientX <= r.right
    }
    const down = (e: PointerEvent) => {
      move(e)
      // a press on the bottle is its own click (resume download), not a dent in the water under it
      if (pointer.inside && !bottleHit.test(e.clientX, e.clientY)) {
        pointer.down = true
        pointer.presses++
      }
    }
    const up = () => (pointer.down = false)
    const leave = () => (pointer.inside = false)
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])

  // Stop rendering when the hero is off screen.
  useEffect(() => {
    // run the loop from half a screen before it's on screen, so it's warm when it appears
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0, rootMargin: '50% 0px' })
    io.observe(ref.current!)
    return () => io.disconnect()
  }, [])

  // Scroll progress through the hero (drives the camera dive).
  useEffect(() => {
    const el = ref.current!
    // On phones a quick flick crosses the whole handoff in a frame or two, so the progress eases toward the scroll
    // position over a few hundred ms instead of jumping (matched by the dive's crossfade in Dive.tsx).
    let target = 0
    let cur = -1
    let raf = 0
    let last = 0
    const apply = () => {
      heroScroll.progress = cur
      el.style.setProperty('--p', String(cur))
      // phones: the name and "Scroll" fade out fully and early, as the beach starts to go under
      if (tall && phone.matches) {
        const t = Math.min(1, Math.max(0, (heroScroll.progress - 0.3) / 0.35))
        el.style.setProperty('--name-o', String(1 - t * t * (3 - 2 * t)))
        // the dive fades in over the beach once the camera is under the surface (~0.87); the beach only fades out
        // at the very end, behind the fully-in dive, so there is never a blank screen between them
        const u = Math.min(1, Math.max(0, (heroScroll.progress - 0.97) / 0.03))
        el.style.setProperty('--stage-o', String(1 - u * u * (3 - 2 * u)))
      } else {
        el.style.removeProperty('--name-o')
        el.style.removeProperty('--stage-o')
      }
    }
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      cur += (target - cur) * (1 - Math.exp(-dt * HANDOFF_EASE))
      if (Math.abs(target - cur) < 0.0005) cur = target
      apply()
      raf = cur === target ? 0 : requestAnimationFrame(tick)
    }
    const on = () => {
      const r = el.getBoundingClientRect()
      const range = Math.max(1, r.height - window.innerHeight)
      target = tall ? Math.min(1, Math.max(0, -r.top / range)) : 0
      if (cur < 0 || !(tall && phone.matches)) {
        // first measure, and desktop: follow the scroll directly
        cancelAnimationFrame(raf)
        raf = 0
        cur = target
        apply()
      } else if (!raf) {
        last = performance.now()
        raf = requestAnimationFrame(tick)
      }
    }
    const phone = window.matchMedia('(max-width: 760px)')
    on()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', on)
      window.removeEventListener('resize', on)
    }
  }, [tall])

  return (
    <>
      {/* pinned for the whole page; outside the hero's stacking context so it stays above everything */}
      <nav className="topbar">
        <a href="#projects">Projects</a>
        <a href="#skills">Skills</a>
        <span className="topbar__spacer" />
        <a className="link" href={LINKS.github} target="_blank" rel="noreferrer">GitHub</a>
        <a className="link" href={LINKS.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
        <a className="link" href={`mailto:${LINKS.email}`}>Email</a>
        <a className="link" href={RESUME_URL} download>Resume</a>
      </nav>
    <header ref={ref} className={`hero${tall ? ' hero--tall' : ''}`}>
      <div ref={stickyRef} className="hero__sticky">
        <div className="hero__stage" aria-hidden="true">
          {gl ? (
            <CanvasBoundary fallback={<div className="hero__fallback" />}>
              <Suspense fallback={null}>
                <HeroCanvas visible={visible} still={still} />
              </Suspense>
            </CanvasBoundary>
          ) : (
            <div className="hero__fallback" />
          )}
        </div>

        <h1 className="hero__name">
          <span>rishit</span>
          <span>bhansali</span>
        </h1>

        <a className="hero__scroll" href="#projects">Scroll</a>

        {gl && <BottleLabel />}

      </div>
    </header>
    </>
  )
}
