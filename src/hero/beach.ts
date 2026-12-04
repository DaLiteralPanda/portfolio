import * as THREE from 'three'

/** Shared beach layout: the shoreline curve, sand height, and where props stand. GLSL twin lives in Ocean.tsx. */
export const shoreJS = (x: number) => 2 + 1.8 * Math.sin(x * 0.11 + 0.6) + 0.9 * Math.sin(x * 0.27 + 1.3) + x * 0.08

/** Sand height without the fine noise (good enough to stand props on; they sink a hair into it). */
export const sandHeight = (x: number, z: number) => (z - shoreJS(x)) * 0.11

/** Umbrella + mat: dry sand above the swash (runup ≤ 1.5), fairly close, right of the name. */
export const PROP_SCALE = 1.0
const UX = 8.5
const UZ = shoreJS(UX) + 2.3
export const UMBRELLA = new THREE.Vector3(UX, sandHeight(UX, UZ), UZ)
export const CANOPY_H = 1.85

/** Shadow ellipse on the sand (cx, cz, rx, rz): under the canopy, nudged away from the light. */
/** Canopy radius relative to the original umbrella (the pole height is unchanged). */
export const CANOPY_SCALE = 1.5
/**
 * Where the message in a bottle starts: inside the swash zone (below the average run-up), so most waves reach it; right of the name and in front of
 * and below the umbrella, clear of the name, pole and mat. Measured on screen at each framing; in between,
 * interpolate on aspect. [aspect, x, height above the shoreline, bottle scale]
 */
const BOTTLE_SPOTS: [aspect: number, x: number, d: number, scale: number][] = [
  [0.78, -3.5, 0.3, 0.75], // 743x947 portrait
  [1.333, -3.0, 0.35, 0.75], // 4:3
  [1.6, -2.3, 0.4, 0.75], // 16:10
  [1.778, -2.0, 0.45, 0.75], // 16:9
]
export function bottleSpot(aspect: number, mobile: boolean) {
  let x: number, d: number, scale: number
  if (mobile) [x, d, scale] = [-3.6, 0.35, 0.75] // the phone layout has its own camera
  else {
    const S = BOTTLE_SPOTS
    const a = Math.min(S[S.length - 1][0], Math.max(S[0][0], aspect))
    let k = 0
    while (k < S.length - 2 && a > S[k + 1][0]) k++
    const t = (a - S[k][0]) / (S[k + 1][0] - S[k][0])
    const lerp = (i: 1 | 2 | 3) => S[k][i] + (S[k + 1][i] - S[k][i]) * t
    ;[x, d, scale] = [lerp(1), lerp(2), lerp(3)]
  }
  const z = shoreJS(x) + d
  return { pos: new THREE.Vector3(x, sandHeight(x, z), z), scale }
}

export const SHADOW = new THREE.Vector4(UX + 0.55, UZ - 0.4, 1.3 * CANOPY_SCALE, 1.0 * CANOPY_SCALE)
