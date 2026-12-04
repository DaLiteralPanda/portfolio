import type { Pts } from './build'

/**
 * Dotted sea life. Moving creatures store body-local points (nose +x); the shader places them each frame
 * along a slow procedural path around an anchor (aG = anchor x, y offset from its depth slot, anchor z, seed).
 * Slots: 0/1/2 = first/second/third project depth, 3 = seabed.
 *   7  school fish   (aEnd = offset in the school; seed >= 10 marks a swirling ring)
 *   8  diver, 9 diver bubbles
 *   10 stingray      (aEnd = speed, scale, start x)
 *   11 reef          (world space; aEnd = base y, phase, sway; sway 0 = rigid)
 *   12 jellyfish
 *   13 cruiser: sharks and the swordfish (aEnd = speed, signed span (sign = direction), tail sweep)
 */
type V3 = [number, number, number]
type G = [number, number, number, number]
const R = Math.random
const gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R())

// ---------- fish species (local, nose +x, about 1 unit long before scaling) ----------

type V2 = [number, number]

/** points along a closed polygon's edge, spaced evenly by length */
function outline(poly: V2[], n: number, z = 0, jit = 0.004): V3[] {
  const seg = poly.map((p, i) => { const q2 = poly[(i + 1) % poly.length]; return Math.hypot(q2[0] - p[0], q2[1] - p[1]) })
  const total = seg.reduce((x, y) => x + y, 0)
  const out: V3[] = []
  for (let i = 0; i < n; i++) {
    let d = R() * total, k = 0
    while (d > seg[k]) { d -= seg[k]; k++ }
    const p = poly[k], q2 = poly[(k + 1) % poly.length], f = d / seg[k]
    out.push([p[0] + (q2[0] - p[0]) * f + gauss() * jit, p[1] + (q2[1] - p[1]) * f + gauss() * jit, z])
  }
  return out
}
function inside(poly: V2[], x: number, y: number) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
/** light interior fill */
function fill(poly: V2[], n: number, z = 0): V3[] {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const out: V3[] = []
  let guard = 0
  while (out.length < n && guard++ < n * 50) {
    const x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0)
    if (inside(poly, x, y)) out.push([x, y, z + (R() - 0.5) * 0.02])
  }
  return out
}
function eye(x: number, y: number, r: number, n: number): V3[] {
  const out: V3[] = []
  for (let i = 0; i < n; i++) { const a = R() * Math.PI * 2, rr = r * Math.sqrt(R()); out.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr, 0.01]) }
  return out
}
/** a fish = body outline (dense) + fins outlines + light fill + bright eye; bright[] marks eye dots */
function build(parts: { poly: V2[]; w: number; z?: number }[], body: V2[], eyeAt: V2, n: number): { p: V3[]; t: number[] } {
  const wsum = parts.reduce((s, p) => s + p.w, 0)
  const p: V3[] = [], t: number[] = [] // t: 1 outline, 0 fill, 2 eye
  for (const part of parts) for (const q2 of outline(part.poly, Math.round(n * 0.66 * (part.w / wsum)), part.z ?? 0)) { p.push(q2); t.push(1) }
  for (const q2 of fill(body, Math.round(n * 0.2))) { p.push(q2); t.push(0) }
  for (const q2 of eye(eyeAt[0], eyeAt[1], 0.022, Math.max(8, Math.round(n * 0.07)))) { p.push(q2); t.push(2) }
  return { p, t }
}

// slim schooling fish, side profile, nose +x, ~1.05 long
const SLIM_BODY: V2[] = [[0.5, 0.0], [0.44, 0.07], [0.3, 0.13], [0.1, 0.16], [-0.12, 0.13], [-0.28, 0.06], [-0.36, 0.035], [-0.52, 0.2], [-0.47, 0.06], [-0.44, 0.0], [-0.47, -0.06], [-0.52, -0.2], [-0.36, -0.035], [-0.28, -0.055], [-0.12, -0.11], [0.1, -0.13], [0.3, -0.1], [0.44, -0.05]]
const SLIM_DORSAL: V2[] = [[0.08, 0.158], [-0.02, 0.32], [-0.14, 0.125]]
const SLIM_PECT: V2[] = [[0.24, -0.02], [0.06, -0.09], [0.1, -0.02]]
const SLIM_ANAL: V2[] = [[-0.12, -0.11], [-0.2, -0.2], [-0.26, -0.065]]
function slimFish(n: number) {
  return build([{ poly: SLIM_BODY, w: 3 }, { poly: SLIM_DORSAL, w: 0.9 }, { poly: SLIM_PECT, w: 0.5, z: 0.02 }, { poly: SLIM_ANAL, w: 0.4 }], SLIM_BODY, [0.36, 0.035], n)
}

// angelfish: tall disc body with long swept dorsal and anal fins
const ANGEL_BODY: V2[] = [[0.34, 0.0], [0.28, 0.12], [0.12, 0.26], [-0.06, 0.28], [-0.22, 0.17], [-0.3, 0.05], [-0.3, -0.05], [-0.22, -0.17], [-0.06, -0.28], [0.12, -0.26], [0.28, -0.12]]
const ANGEL_DORSAL: V2[] = [[0.06, 0.275], [-0.2, 0.42], [-0.5, 0.66], [-0.24, 0.17]]
const ANGEL_ANAL: V2[] = [[0.06, -0.275], [-0.2, -0.42], [-0.5, -0.66], [-0.24, -0.17]]
const ANGEL_TAIL: V2[] = [[-0.3, 0.04], [-0.46, 0.16], [-0.43, 0.0], [-0.46, -0.16], [-0.3, -0.04]]
const ANGEL_PECT: V2[] = [[0.12, -0.02], [-0.04, -0.1], [-0.01, -0.01]]
function angelFish(n: number) {
  return build([{ poly: ANGEL_BODY, w: 2.6 }, { poly: ANGEL_DORSAL, w: 1.2 }, { poly: ANGEL_ANAL, w: 1.2 }, { poly: ANGEL_TAIL, w: 0.7 }, { poly: ANGEL_PECT, w: 0.4, z: 0.02 }], ANGEL_BODY, [0.2, 0.07], n)
}

// pufferfish: round spiny outline, little tail
const PUFF_BODY: V2[] = Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; const r = i % 2 ? 0.24 : 0.2; return [Math.cos(a) * r * 1.05, Math.sin(a) * r] as V2 })
const PUFF_TAIL: V2[] = [[-0.2, 0.03], [-0.34, 0.11], [-0.31, 0.0], [-0.34, -0.11], [-0.2, -0.03]]
function puffer(n: number) {
  return build([{ poly: PUFF_BODY, w: 3 }, { poly: PUFF_TAIL, w: 0.7 }], PUFF_BODY, [0.11, 0.06], n)
}

type Species = (n: number) => { p: V3[]; t: number[] }

/** fish offsets inside an ellipsoid with a minimum spacing (no clumps) */
function spaced(count: number, spread: V3, minD: number): V3[] {
  const out: V3[] = []
  let guard = 0
  while (out.length < count && guard++ < count * 600) {
    const o: V3 = [(R() * 2 - 1) * spread[0], (R() * 2 - 1) * spread[1], (R() * 2 - 1) * spread[2]]
    if ((o[0] / spread[0]) ** 2 + (o[1] / spread[1]) ** 2 + (o[2] / spread[2]) ** 2 > 1) continue
    if (out.every((p) => Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) >= minD)) out.push(o)
  }
  return out
}

function school(P: Pts, slot: number, anchor: V3, seed: number, fish: number, per: number, spread: V3, opts: { species?: Species; size?: number; swirl?: boolean; minD?: number } = {}) {
  const species = opts.species ?? slimFish
  const size = opts.size ?? 1.3
  let offs: V3[]
  if (opts.swirl) {
    offs = []
    for (let f = 0; f < fish; f++) {
      const a = (f / fish) * Math.PI * 2 + (R() - 0.5) * 0.1, rr = spread[0] + (f % 2) * 1.0
      offs.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.6, ((f % 3) - 1) * 0.5])
    }
  } else offs = spaced(fish, spread, opts.minD ?? size * 1.7)
  for (const o of offs) {
    const sc = size * (0.82 + R() * 0.36) // a little size variety within the school
    const f = species(per)
    // aBright doubles as the dot role: outline ~1, fill ~0.3, eye 1.6 (the shader draws outline dots a bit larger)
    f.p.forEach((l, i) => P.add([l[0] * sc, l[1] * sc, l[2] * sc], 7, f.t[i] === 1 ? 1.0 : f.t[i] === 2 ? 1.6 : 0.3, o, [anchor[0], anchor[1], anchor[2], opts.swirl ? seed + 10 : seed], slot))
  }
}

// ---------- big animals ----------

// ---------- diver: a 3D body from tapered capsules and ellipsoids, surface-sampled, lit from above ----------

type Put = (p: V3, b: number) => void
const shade = (ny: number) => 0.32 + 0.68 * Math.max(0, ny * 0.8 + 0.2) // brighter on the lit top

/** tapered capsule from a (radius ra) to b (radius rb); dots spread by surface area, fewer on the shaded underside */
function capsule(put: Put, a: V3, b: V3, ra: number, rb: number, density: number) {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len = Math.hypot(...d)
  const dn: V3 = [d[0] / len, d[1] / len, d[2] / len]
  const up: V3 = Math.abs(dn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  let u: V3 = [dn[1] * up[2] - dn[2] * up[1], dn[2] * up[0] - dn[0] * up[2], dn[0] * up[1] - dn[1] * up[0]]
  const ul = Math.hypot(...u); u = [u[0] / ul, u[1] / ul, u[2] / ul]
  const v: V3 = [dn[1] * u[2] - dn[2] * u[1], dn[2] * u[0] - dn[0] * u[2], dn[0] * u[1] - dn[1] * u[0]]
  const area = Math.PI * (ra + rb) * len + 2 * Math.PI * (ra * ra + rb * rb)
  const n = Math.round(area * density) + 6
  for (let i = 0; i < n; i++) {
    const ang = R() * Math.PI * 2
    const c = Math.cos(ang), s2 = Math.sin(ang)
    let nrm: V3, p: V3
    const cap = R() * area
    if (cap < Math.PI * (ra + rb) * len) {
      const t = R(), r = ra + (rb - ra) * t
      nrm = [c * u[0] + s2 * v[0], c * u[1] + s2 * v[1], c * u[2] + s2 * v[2]]
      p = [a[0] + d[0] * t + nrm[0] * r, a[1] + d[1] * t + nrm[1] * r, a[2] + d[2] * t + nrm[2] * r]
    } else {
      const end = R() < ra * ra / (ra * ra + rb * rb) ? 0 : 1
      const o = end ? b : a, r = end ? rb : ra, sgn = end ? 1 : -1
      const h = Math.sqrt(R()), rr = Math.sqrt(1 - h * h)
      nrm = [sgn * dn[0] * h + (c * u[0] + s2 * v[0]) * rr, sgn * dn[1] * h + (c * u[1] + s2 * v[1]) * rr, sgn * dn[2] * h + (c * u[2] + s2 * v[2]) * rr]
      p = [o[0] + nrm[0] * r, o[1] + nrm[1] * r, o[2] + nrm[2] * r]
    }
    if (nrm[1] < -0.3 && R() < 0.55) continue
    put(p, shade(nrm[1]))
  }
}
function ellipsoid(put: Put, c: V3, r: V3, density: number, bright = 1) {
  const area = 4 * Math.PI * Math.pow((r[0] * r[1] + r[1] * r[2] + r[0] * r[2]) / 3, 1)
  const n = Math.round(area * density) + 6
  for (let i = 0; i < n; i++) {
    const u2 = R() * 2 - 1, a = R() * Math.PI * 2, s2 = Math.sqrt(1 - u2 * u2)
    const nx = s2 * Math.cos(a), ny = u2, nz = s2 * Math.sin(a)
    if (ny < -0.3 && R() < 0.55) continue
    put([c[0] + nx * r[0], c[1] + ny * r[1], c[2] + nz * r[2]], shade(ny) * bright)
  }
}
/** a flat tapered fin blade (horizontal), from the ankle back */
function fin(put: Put, a: V3, len: number, w0: number, w1: number, n: number) {
  for (let i = 0; i < n; i++) {
    const t = R(), w = w0 + (w1 - w0) * t
    const edge = R() < 0.4
    const zz = edge ? (R() < 0.5 ? -1 : 1) * w : (R() * 2 - 1) * w
    put([a[0] - t * len, a[1] + 0.012 * Math.sin(t * 3), a[2] + zz], edge ? 0.95 : 0.6)
  }
}

function diver(P: Pts, slot: number, anchor: V3, q: number) {
  const g: G = [anchor[0], anchor[1], anchor[2], 0]
  const D = 2600 * q // dots per unit area
  const put: Put = (p, b) => P.add(p, 8, b, [0, 0, 0], g, slot)
  // head with mask, neck
  ellipsoid(put, [0.86, 0.06, 0], [0.12, 0.11, 0.1], D)
  ellipsoid(put, [0.95, 0.05, 0], [0.035, 0.05, 0.075], D * 1.5, 1.4) // mask glass
  capsule(put, [0.72, 0.04, 0], [0.8, 0.05, 0], 0.055, 0.05, D)
  // torso: chest wider at the shoulders, tapering to the hips
  ellipsoid(put, [0.48, 0.02, 0], [0.24, 0.13, 0.19], D)
  capsule(put, [0.4, 0.01, 0], [0.06, 0.0, 0], 0.15, 0.12, D)
  ellipsoid(put, [0.04, -0.005, 0], [0.13, 0.1, 0.15], D)
  // arms: one reaching forward, one bent back along the body
  capsule(put, [0.6, 0.03, 0.17], [0.84, -0.05, 0.23], 0.05, 0.042, D)
  capsule(put, [0.84, -0.05, 0.23], [1.1, -0.01, 0.17], 0.042, 0.035, D)
  ellipsoid(put, [1.15, -0.01, 0.16], [0.05, 0.022, 0.035], D)
  capsule(put, [0.6, 0.03, -0.17], [0.42, -0.14, -0.24], 0.05, 0.042, D)
  capsule(put, [0.42, -0.14, -0.24], [0.22, -0.12, -0.2], 0.042, 0.035, D)
  // legs: thighs, calves, long tapered fins (z marks the leg so the shader kicks them in turn)
  for (const z of [0.09, -0.09]) {
    capsule(put, [0.0, 0.0, z], [-0.42, -0.02, z * 1.05], 0.08, 0.06, D)
    capsule(put, [-0.42, -0.02, z * 1.05], [-0.8, 0.0, z * 1.1], 0.058, 0.04, D)
    fin(put, [-0.82, 0.0, z * 1.1], 0.55, 0.06, 0.13, Math.round(700 * q) + 30)
  }
  // tank strapped along the back, regulator hose over the shoulder to the mouth
  capsule(put, [0.52, 0.2, 0], [-0.04, 0.18, 0], 0.085, 0.085, D)
  capsule(put, [0.5, 0.27, 0.0], [0.7, 0.16, 0.06], 0.012, 0.012, D * 2)
  capsule(put, [0.7, 0.16, 0.06], [0.93, -0.02, 0.05], 0.012, 0.012, D * 2)
  for (const x of [0.38, 0.12]) capsule(put, [x, 0.27, 0.0], [x, 0.0, 0.16], 0.01, 0.01, D) // strap
  // bubbles: small separate dots, each with its own phase and drift (aEnd = phase, wobble)
  for (let k = 0; k < Math.round(70 * q) + 10; k++) P.add([gauss() * 0.05, 0, gauss() * 0.05], 9, 0.75, [R(), R(), 0], g, slot)
}

/** stingray: diamond disc with brighter edges and a long tail; speed, scale and start x per ray */
function ray(P: Pts, slot: number, anchor: V3, seed: number, q: number, speed: number, scale: number, x0: number) {
  const g: G = [anchor[0], anchor[1], anchor[2], seed]
  const e: V3 = [speed, scale, x0]
  const n = Math.round(800 * q) + 60
  for (let i = 0; i < n; i++) {
    let x = 0, z = 0
    do { x = R() * 2 - 1; z = R() * 2 - 1 } while (Math.abs(x) / 0.9 + Math.abs(z) > 1)
    const edge = Math.abs(x) / 0.9 + Math.abs(z) > 0.85 ? 0.8 : 0.45
    P.add([x * 0.9, (1 - Math.abs(z)) * 0.06 * R(), z * 1.5], 10, edge, e, g, slot)
  }
  for (let i = 0; i < Math.round(90 * q) + 10; i++) P.add([-0.8 - R() * 1.8, 0, gauss() * 0.01], 10, 0.6, e, g, slot)
}

/** sample a spindle body along x from tail (x0) to nose (x1) with height/width profiles */
function spindle(out: V3[], n: number, x0: number, x1: number, h: number, w: number, noseSharp = 0.6) {
  for (let i = 0; i < n; i++) {
    const s = R()
    const prof = Math.pow(Math.sin(Math.PI * Math.pow(s, noseSharp)), 0.8)
    const a = R() * Math.PI * 2
    const rim = R() < 0.6 ? 1 : Math.sqrt(R())
    out.push([x0 + (x1 - x0) * s, Math.cos(a) * prof * h * rim + (s - 0.5) * 0.04 * h, Math.sin(a) * prof * w * rim])
  }
}
function tri(out: V3[], n: number, a: V3, b: V3, c: V3, edge = 0.5) {
  for (let i = 0; i < n; i++) {
    let u = R(), v = R()
    if (u + v > 1) { u = 1 - u; v = 1 - v }
    if (R() < edge) { // favour the edges so fins read as outlines
      const k = R(); const e = Math.floor(R() * 3)
      const [p, q2] = e === 0 ? [a, b] : e === 1 ? [b, c] : [c, a]
      out.push([p[0] + (q2[0] - p[0]) * k, p[1] + (q2[1] - p[1]) * k, p[2] + (q2[2] - p[2]) * k])
    } else out.push([a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v, a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v])
  }
}

/** shark: long spindle body, tall dorsal fin, swept pectorals, crescent tail with a taller upper lobe. ~4 long */
function sharkShape(q: number): V3[] {
  const o: V3[] = []
  const k = (n: number) => Math.round(n * q) + 12
  spindle(o, k(1100), -1.8, 2.0, 0.42, 0.32, 0.75)
  tri(o, k(170), [0.1, 0.36, 0], [0.75, 0.38, 0], [-0.15, 1.15, 0]) // dorsal
  tri(o, k(60), [-1.2, 0.18, 0], [-0.95, 0.18, 0], [-1.25, 0.42, 0]) // second dorsal
  for (const z of [-1, 1]) tri(o, k(130), [0.8, -0.2, 0.2 * z], [0.35, -0.22, 0.25 * z], [-0.2, -0.75, 1.0 * z]) // pectorals
  tri(o, k(150), [-1.75, 0.05, 0], [-1.95, 0.08, 0], [-2.55, 1.0, 0]) // upper tail lobe
  tri(o, k(100), [-1.75, -0.02, 0], [-1.95, 0.0, 0], [-2.35, -0.62, 0]) // lower tail lobe
  return o
}

/** swordfish: slim body, very long bill, tall sail, crescent tail. ~3.6 long */
function swordShape(q: number): V3[] {
  const o: V3[] = []
  const k = (n: number) => Math.round(n * q) + 12
  spindle(o, k(700), -1.4, 1.2, 0.26, 0.18, 0.7)
  for (let i = 0; i < k(160); i++) { const s = R(); o.push([1.15 + s * 1.5, 0.02 - s * 0.02 + gauss() * 0.008, gauss() * 0.008]) } // bill
  tri(o, k(150), [0.75, 0.22, 0], [0.05, 0.2, 0], [0.55, 0.95, 0]) // tall dorsal sail
  tri(o, k(120), [-1.35, 0.03, 0], [-1.5, 0.04, 0], [-2.0, 0.8, 0])
  tri(o, k(120), [-1.35, -0.02, 0], [-1.5, -0.02, 0], [-2.0, -0.75, 0])
  for (const z of [-1, 1]) tri(o, k(50), [0.6, -0.15, 0.1 * z], [0.4, -0.15, 0.1 * z], [0.1, -0.55, 0.3 * z])
  return o
}

function cruiser(P: Pts, shape: V3[], scale: number, slot: number, anchor: V3, seed: number, speed: number, span: number, sweep: number) {
  const g: G = [anchor[0], anchor[1], anchor[2], seed]
  for (const l of shape) P.add([l[0] * scale, l[1] * scale, l[2] * scale], 13, 0.6 + R() * 0.2, [speed, span, sweep], g, slot)
}

function jelly(P: Pts, anchor: V3, seed: number, q: number, slot: number) {
  const g: G = [anchor[0], anchor[1], anchor[2], seed]
  for (let i = 0; i < Math.round(260 * q) + 30; i++) {
    const a = R() * Math.PI * 2, c = R()
    P.add([Math.cos(a) * Math.sqrt(1 - c * c) * 0.45, c * 0.32, Math.sin(a) * Math.sqrt(1 - c * c) * 0.45], 12, c > 0.15 ? 0.45 : 0.7, [0, 0, 0], g, slot)
  }
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2
    for (let i = 0; i < Math.round(30 * q) + 6; i++) { const s = R(); P.add([Math.cos(a) * 0.3, -s * 1.4, Math.sin(a) * 0.3], 12, 0.4, [s, 0, 0], g, slot) }
  }
}

// ---------- reef ----------

type Add = (p: V3, b: number, sway?: number) => void

/** staghorn: recursive tapered cylinders that fork; brighter where the surface faces up (toward the light) */
function staghorn(add: Add, base: V3, q: number, h: number) {
  const branch = (a: V3, d: V3, len: number, r: number, depth: number) => {
    const n = Math.round(len * r * 520 * q) + 6
    // two perpendicular axes around d
    const up: V3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
    const u: V3 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]
    const ul = Math.hypot(...u); u[0] /= ul; u[1] /= ul; u[2] /= ul
    const v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
    for (let i = 0; i < n; i++) {
      const s = R(), ang = R() * Math.PI * 2
      const rr = r * (1 - 0.45 * s)
      const nx = Math.cos(ang) * u[0] + Math.sin(ang) * v[0], ny = Math.cos(ang) * u[1] + Math.sin(ang) * v[1], nz = Math.cos(ang) * u[2] + Math.sin(ang) * v[2]
      if (ny < -0.2 && R() < 0.6) continue // fewer dots on the shaded underside
      add([a[0] + d[0] * len * s + nx * rr, a[1] + d[1] * len * s + ny * rr, a[2] + d[2] * len * s + nz * rr], 0.4 + 0.45 * Math.max(0, ny) + (depth > 2 ? 0.15 : 0))
    }
    // rounded tip
    if (depth >= 4 || len < 0.18) return
    const tip: V3 = [a[0] + d[0] * len, a[1] + d[1] * len, a[2] + d[2] * len]
    const kids = R() < 0.35 ? 3 : 2
    for (let k = 0; k < kids; k++) {
      const spread = 0.45 + R() * 0.35
      const nd: V3 = [d[0] + gauss() * spread, d[1] + 0.25, d[2] + gauss() * spread]
      const l = Math.hypot(...nd)
      branch(tip, [nd[0] / l, nd[1] / l, nd[2] / l], len * (0.68 + R() * 0.15), r * 0.72, depth + 1)
    }
  }
  const trunks = 3 + Math.floor(R() * 3)
  for (let i = 0; i < trunks; i++) {
    const d: V3 = [gauss() * 0.45, 1, gauss() * 0.45]
    const l = Math.hypot(...d)
    branch([base[0] + gauss() * 0.25, base[1], base[2] + gauss() * 0.25], [d[0] / l, d[1] / l, d[2] / l], h * (0.35 + R() * 0.15), 0.1, 0)
  }
}

/** sea fan: a flat lacy fan, a vein network that branches many times inside one plane */
function seaFan(add: Add, base: V3, q: number, h: number, yaw = R() * Math.PI) {
  const cx = Math.cos(yaw), cz = Math.sin(yaw)
  const put = (x: number, y: number, b: number) => add([base[0] + cx * x, base[1] + y, base[2] + cz * x + (R() - 0.5) * 0.03], b, 0.12)
  const vein = (x: number, y: number, ang: number, len: number, depth: number) => {
    const n = Math.round(len * 70 * q) + 3
    for (let i = 0; i < n; i++) { const s = R(); put(x + Math.sin(ang) * len * s, y + Math.cos(ang) * len * s, 0.35 + 0.08 * (6 - depth)) }
    if (depth >= 6) return
    const ex = x + Math.sin(ang) * len, ey = y + Math.cos(ang) * len
    const dev = 0.22 + R() * 0.2
    vein(ex, ey, Math.max(-1.25, Math.min(1.25, ang - dev)), len * 0.78, depth + 1)
    vein(ex, ey, Math.max(-1.25, Math.min(1.25, ang + dev)), len * 0.78, depth + 1)
  }
  vein(0, 0, 0, h * 0.18, 0) // short trunk
  for (const a of [-0.7, -0.25, 0.25, 0.7]) vein(0, h * 0.18, a, h * 0.2, 1)
  // fine lace across the fan
  for (let i = 0; i < Math.round(320 * q); i++) {
    const a = (R() - 0.5) * 2.4, rr = h * (0.25 + Math.sqrt(R()) * 0.75)
    put(Math.sin(a) * rr, h * 0.12 + Math.cos(a) * rr * 0.85, 0.2)
  }
}

/** brain coral: a squat dome covered in meandering ridges */
function brain(add: Add, base: V3, q: number, r: number) {
  const n = Math.round(1500 * q * r) + 60
  const ph = R() * 10
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, c = Math.sqrt(R())
    const s = Math.sqrt(1 - c * c)
    const x = Math.cos(a) * s, z = Math.sin(a) * s, y = c
    const f = Math.sin(x * 9 + Math.sin(z * 7 + ph) * 1.8) + Math.cos(z * 9 + Math.sin(x * 6 - ph) * 1.6)
    const ridge = Math.abs(f) < 0.32
    if (!ridge && R() < 0.75) continue
    const lift = ridge ? 1.04 : 1
    add([base[0] + x * r * lift, base[1] + y * r * 0.62 * lift, base[2] + z * r * lift], ridge ? 0.45 + 0.4 * y : 0.2)
  }
}

/** barrel sponge: a flared open cylinder with vertical ribs and a bright rim */
function barrel(add: Add, base: V3, q: number, h: number) {
  const r0 = 0.35 + R() * 0.2
  const n = Math.round(900 * q * h) + 40
  for (let i = 0; i < n; i++) {
    const s = R(), a = R() * Math.PI * 2
    const rib = Math.abs(Math.sin(a * 7)) > 0.8
    if (!rib && R() < 0.55) continue
    const r = r0 * (0.75 + 0.55 * s) * (rib ? 1.05 : 1)
    add([base[0] + Math.cos(a) * r, base[1] + s * h, base[2] + Math.sin(a) * r], rib ? 0.5 : 0.25)
  }
  for (let i = 0; i < Math.round(160 * q) + 10; i++) { const a = R() * Math.PI * 2; add([base[0] + Math.cos(a) * r0 * 1.3, base[1] + h, base[2] + Math.sin(a) * r0 * 1.3], 0.75) }
}

/** tube sponges: a clump of thin upright tubes with rim rings */
function tubes(add: Add, base: V3, q: number) {
  const m = 4 + Math.floor(R() * 4)
  for (let t = 0; t < m; t++) {
    const bx = base[0] + gauss() * 0.3, bz = base[2] + gauss() * 0.3, h = 0.7 + R() * 1.4, r = 0.07 + R() * 0.05
    for (let i = 0; i < Math.round(160 * q * h) + 10; i++) { const s = R(), a = R() * Math.PI * 2; add([bx + Math.cos(a) * r, base[1] + s * h, bz + Math.sin(a) * r], 0.35) }
    for (let i = 0; i < Math.round(40 * q) + 6; i++) { const a = R() * Math.PI * 2; add([bx + Math.cos(a) * r * 1.2, base[1] + h, bz + Math.sin(a) * r * 1.2], 0.75) }
  }
}

/** kelp (tall) or sea grass (short blades); these sway */
function weed(add: Add, base: V3, q: number, tall: boolean) {
  const blades = tall ? 4 : 12
  for (let s = 0; s < blades; s++) {
    const bx = base[0] + gauss() * (tall ? 0.5 : 0.7), bz = base[2] + gauss() * (tall ? 0.5 : 0.7)
    const h = tall ? 3 + R() * 4 : 0.4 + R() * 0.6
    const m = Math.round(h * (tall ? 30 : 40) * q) + 5
    for (let j = 0; j < m; j++) {
      const y = R() * h
      const leaf = tall && j % 4 === 0 ? 0.14 : 0
      add([bx + gauss() * 0.03 + leaf, base[1] + y, bz + gauss() * 0.03], 0.4, tall ? 0.5 : 1.4)
    }
  }
}

function reef(P: Pts, q: number, sandY: (x: number, z: number) => number) {
  // a few distinct pieces on the right of the final screen, with dark gaps between them.
  // fans face the camera (yaw ~ 0) so they read as fans, never as an edge-on streak.
  const items: [number, number, (add: Add, base: V3) => void][] = [
    [2.6, -4.5, (add, base) => tubes(add, base, q)],
    [5.4, -5.5, (add, base) => brain(add, base, q, 0.7)],
    [8.6, -6.5, (add, base) => seaFan(add, base, q, 1.7, 0.1)],
    [3.8, -9, (add, base) => staghorn(add, base, q, 1.8)],
    [11.5, -9.5, (add, base) => tubes(add, base, q)],
    [7.2, -11.5, (add, base) => brain(add, base, q, 0.9)],
    [1.2, -13, (add, base) => seaFan(add, base, q, 2.0, -0.15)],
    [14.5, -13.5, (add, base) => staghorn(add, base, q, 2.4)],
    [9.8, -16, (add, base) => seaFan(add, base, q, 2.4, 0.2)],
    [4.5, -18, (add, base) => barrel(add, base, q, 1.1)],
    [17, -19, (add, base) => brain(add, base, q, 1.2)],
    [12.5, -22, (add, base) => staghorn(add, base, q, 2.8)],
  ]
  items.forEach(([x, z, draw]) => {
    const by = sandY(x, z)
    const ph = R() * 6.3
    draw((p, b, sway = 0) => P.add(p, 11, b, [by, ph, sway]), [x, by, z])
  })
}

export function addCreatures(P: Pts, narrow: boolean, sandY: (x: number, z: number) => number) {
  const q = narrow ? 0.45 : 1
  const per = narrow ? 160 : 320
  const sx = narrow ? 0.4 : 1 // keep narrow screens' life closer to the centre

  // first project: a slim school, a few angelfish, the diver, one large ray gliding close
  // project 1's panel spans most of the width, so its life sits in the open water above and below it
  school(P, 0, [10.5 * sx, 0.8, -17], 1.3, narrow ? 3 : 5, per, [1.6, 3.2, 3.0], { size: 2.8, minD: 2.6 }) // open strip right of the panel
  school(P, 0, [1.8 * sx, -2.6, -8], 9.4, 1, per, [0.3, 0.2, 0.2], { size: 2.2 }) // one close fish below the panel
  school(P, 0, [10.5 * sx, -4.6, -15], 4.1, narrow ? 1 : 2, per, [1.4, 0.6, 1.4], { species: angelFish, size: 2.4, minD: 2.4 })
  diver(P, 0, [1.5 * sx, 3.0, -11], q)
  ray(P, 0, [0, -5.0, -20], 0.0, q, 0.02, 1.8, 6)

  // second project: a shark cruising the background, a swirling ring, a medium ray, two puffers
  cruiser(P, sharkShape(q), 2.6, 1, [8 * sx, 0.5, -26], 0.2, 0.012, -34, 1)
  school(P, 1, [-7 * sx, -4.4, -17], 2.2, narrow ? 10 : 18, per, [3.0, 0, 0], { swirl: true, size: 1.3 }) // left side, as asked
  ray(P, 1, [0, -2.0, -13], 3.0, q, 0.025, 2.4, 0)
  school(P, 1, [5 * sx, -3.5, -11], 6.3, 2, per, [1.5, 0.5, 0.8], { species: puffer, size: 1.4, minD: 1.6 })

  // third project: jellyfish, a fast swordfish pass, a small distant ray, a few angelfish
  jelly(P, [4 * sx, -0.5, -10], 0.4, q, 2)
  jelly(P, [6.5 * sx, 1.5, -13], 2.7, q, 2)
  jelly(P, [3 * sx, 2.5, -16], 5.1, q, 2)
  cruiser(P, swordShape(q), 1.6, 2, [7 * sx, -2.5, -15], 0.6, 0.06, 30, 0.6)
  ray(P, 2, [0, 3.5, -22], 6.0, q, 0.02, 1.8, 2)
  school(P, 2, [9 * sx, -3.8, -16], 8.8, narrow ? 3 : 5, per, [2.2, 0.8, 1.2], { species: angelFish, size: 1.0, minD: 1.8 })

  // seabed: reef patches, a second shark far off, a ray gliding low, a jellyfish
  reef(P, q, sandY)
  cruiser(P, sharkShape(q), 2.2, 3, [4 * sx, 7, -30], 0.75, 0.01, 40, 1)
  ray(P, 3, [0, 3.0, -14], 9.0, q, 0.018, 2.6, 0)
  jelly(P, [6 * sx, 6, -14], 0.4, q, 3)
}
