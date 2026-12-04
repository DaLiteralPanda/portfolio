import { useEffect, useState } from 'react'

export function useMedia(query: string) {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setM(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return m
}

export const useReducedMotion = () => {
  const m = useMedia('(prefers-reduced-motion: reduce)')
  // Dev-only override for checking the still mode: ?rm
  return m || (import.meta.env.DEV && new URLSearchParams(location.search).has('rm'))
}

export function hasWebGL() {
  if (new URLSearchParams(location.search).has('nogl')) return false
  try {
    const c = document.createElement('canvas')
    return !!c.getContext('webgl2')
  } catch {
    return false
  }
}
