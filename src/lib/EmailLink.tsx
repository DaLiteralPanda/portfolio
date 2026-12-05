import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { LINKS } from '../content'

/** Puts text on the clipboard. The async API needs a secure context; plain-http LAN previews fall back to execCommand. */
function copy(text: string) {
  if (window.isSecureContext && navigator.clipboard) {
    navigator.clipboard.writeText(text).catch(() => legacyCopy(text))
  } else {
    legacyCopy(text)
  }
}
function legacyCopy(text: string) {
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
  document.body.appendChild(ta)
  ta.select()
  try { document.execCommand('copy') } catch { /* nothing else to try */ }
  ta.remove()
}

/**
 * "Email" link. It still opens the mail app via mailto:, but many laptops have none set up, so the click also copies
 * the address and shows it in a small notice at the bottom center. That way every click visibly does something.
 */
export default function EmailLink() {
  const [shown, setShown] = useState(0) // bumps on each click, so a repeat click restarts the notice
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <>
      <a
        className="link"
        href={`mailto:${LINKS.email}`}
        onClick={() => {
          copy(LINKS.email)
          setShown((n) => n + 1)
          clearTimeout(timer.current)
          timer.current = window.setTimeout(() => setShown(0), 2600)
        }}
      >
        Email
      </a>
      {shown > 0 &&
        createPortal(
          <div key={shown} className="toast mono" role="status">
            {LINKS.email} copied
          </div>,
          document.body,
        )}
    </>
  )
}
