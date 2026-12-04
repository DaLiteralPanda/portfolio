import { useEffect, useRef } from 'react'
import { RESUME_NAME, RESUME_URL } from './ResumeDownload'
import './resume.css'

/**
 * The crisp label beside the message in a bottle: a real link (so keyboard and screen readers get it too).
 * BeachProps' render loop projects the bottle to the screen each frame and writes the transform, opacity and
 * visibility straight to this element (no React re-render).
 */
export const bottleLabel: { el: HTMLAnchorElement | null } = { el: null }

export default function BottleLabel() {
  const ref = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    bottleLabel.el = ref.current
    return () => {
      bottleLabel.el = null
    }
  }, [])
  return (
    <a ref={ref} className="bottle-label" href={RESUME_URL} download={RESUME_NAME} style={{ opacity: 0, visibility: 'hidden' }}>
      <span>resume ↓</span>
    </a>
  )
}
