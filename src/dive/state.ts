/** Shared, mutable dive state: written by the DOM scroll handler, read by the render loop. */
export const DEPTH = 60 // world units from just under the surface to the last camera stop
export const CAM_TOP = -2.6
export const FLOOR = CAM_TOP - DEPTH - 3.0

/** camera height while the dive section slides in under the departing hero: just under the sheet */
export const ENTRY_Y = -1.1

export const dive = {
  progress: 0,
  /** 0..1 while the dive section scrolls up into the viewport (before it pins) */
  pre: 0,
  /** progress at which each project panel is centred in the viewport */
  panelP: [0.2, 0.45, 0.7],
  narrow: false,
}

/** slow just under the surface, so the first project sits in lit water near the underside */
export const camY = (p: number) => CAM_TOP - DEPTH * Math.pow(p, 1.7)

/** pitch: look up at the underside while entering, level out, tip down to the seabed at the end */
const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const downPitch = (p: number) => 0.4 * sm(0.86, 1, p)
export const camPitch = (p: number) => 0.35 * (1 - sm(0, 0.3, p)) - downPitch(p)
