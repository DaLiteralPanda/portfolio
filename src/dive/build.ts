import { CAM_TOP, FLOOR } from './state'
import { addCreatures } from './creatures'

/** Point attributes for the whole underwater scene, built once. */
type V3 = [number, number, number]

export class Pts {
  pos: number[] = []
  end: number[] = []
  kind: number[] = []
  bright: number[] = []
  rand: number[] = []
  g: number[] = []
  slot: number[] = []
  add(p: V3, kind: number, bright: number, end: V3 = [0, 0, 0], g: [number, number, number, number] = [0, 0, 0, 0], slot = 0) {
    this.g.push(...g)
    this.slot.push(slot)
    this.pos.push(...p)
    this.end.push(...end)
    this.kind.push(kind)
    this.bright.push(bright)
    this.rand.push(Math.random())
  }
}

const R = Math.random
const gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R())
const sandY = (x: number, z: number) =>
  FLOOR + 0.12 * Math.sin(x * 2.1 + Math.sin(z * 0.4) * 2) + 1.1 * Math.sin(x * 0.17 + z * 0.11) + 0.7 * Math.cos(z * 0.23 - x * 0.05)

export function buildScene(narrow: boolean) {
  const q = narrow ? 0.45 : 1
  const P = new Pts()

  // 0: the surface from below, a dot grid that the shader ripples
  const nx = Math.round(270 * Math.sqrt(q)), nz = Math.round(210 * Math.sqrt(q))
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = -22 + 44 * R()
    const z = 6 - 40 * R()
    P.add([x, 0, z], 0, 0.75)
  }

  // fine patch overhead so the sheet still reads as a surface right above the camera
  const fx = Math.round(230 * Math.sqrt(q)), fz = Math.round(190 * Math.sqrt(q))
  for (let i = 0; i < fx; i++) for (let j = 0; j < fz; j++) {
    const x = -8 + 16 * R()
    const z = 3 - 13 * R()
    if (x > -22 && Math.abs(x) < 8 && z < 3 && z > -10) P.add([x, 0, z], 0, 0.6)
  }

  // 1: light shafts: a few soft columns fanning out from a point high above, fading out by ~25 units down
  const shafts = narrow ? 4 : 6
  const focal: V3 = [0, 45, -14]
  for (let s = 0; s < shafts; s++) {
    const x0 = -14 + (28 * (s + 0.2 + R() * 0.6)) / shafts
    const z0 = -6 - R() * 16
    const d: V3 = [x0 - focal[0], -focal[1], z0 - focal[2]]
    const dl = Math.hypot(d[0], d[1], d[2])
    const len = 18 + R() * 8
    const phase = R() * 10
    const n = Math.round(900 * q)
    for (let i = 0; i < n; i++) {
      const t = Math.pow(R(), 1.8)
      const r = 0.45 + 1.6 * t
      const l = len * t
      P.add([x0 + (d[0] / dl) * l + gauss() * r, (d[1] / dl) * l, z0 + (d[2] / dl) * l + gauss() * r * 0.7], 1, 0.55, [t, phase, 0])
    }
  }

  // 2: particulate in a wrapping volume around the camera; 3: rising bubbles
  const BOX: V3 = [36, 30, 40]
  for (let i = 0; i < 32000 * q; i++) P.add([(R() - 0.5) * BOX[0], CAM_TOP + (R() - 0.5) * BOX[1], (R() - 0.5) * BOX[2]], 2, 0.45 + R() * 0.55)
  // bubble streams: fixed sources, small clustered bubbles rising (y wraps around the camera in the shader)
  const streams = narrow ? 9 : 16
  const sources: [number, number][] = []
  for (let s = 0; s < streams; s++) {
    const sx = (R() - 0.5) * (narrow ? 10 : 24), sz = -5 - R() * 18
    sources.push([sx, sz])
    const speed = 1.0 + R() * 0.8
    const clumps = Math.round(26 * q) + 8
    for (let c = 0; c < clumps; c++) {
      const cy = R() * 30, cx = gauss() * 0.6, cz = gauss() * 0.6
      const m = 4 + Math.floor(R() * 6)
      for (let i = 0; i < m; i++) P.add([cx + gauss() * 0.9, cy + gauss() * 0.18, cz + gauss() * 0.9], 3, 1.0 + R() * 0.5, [sx, sz, speed])
    }
  }

  // 4: seabed: undulating sand with ripple crests, and dotted rocks where the bubble streams start
  const sx = Math.round(300 * Math.sqrt(q)), sz = Math.round(200 * Math.sqrt(q))
  for (let i = 0; i < sx; i++) for (let j = 0; j < sz; j++) {
    const x = -32 + (64 * (i + R())) / sx
    const z = 6 - (50 * (j + R())) / sz
    const rip = Math.sin(x * 2.1 + Math.sin(z * 0.4) * 2)
    const y = sandY(x, z)
    P.add([x, y, z], 4, 0.5 + 0.35 * Math.max(0, rip) + R() * 0.25)
  }
  const rocks: [number, number, number][] = sources.map(([x, z]) => [x, z, 0.7 + R() * 0.9])
  for (let i = 0; i < 6; i++) rocks.push([(R() - 0.5) * 40, -4 - R() * 30, 1 + R() * 1.4])
  for (const [rx, rz, rr] of rocks) {
    const n = Math.round(420 * q * rr) + 40
    const by = sandY(rx, rz)
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, c = R() // upper hemisphere, lumpy
      const lump = 1 + 0.25 * Math.sin(a * 3 + rr * 7) * Math.sin(c * 5)
      const h = Math.sqrt(c)
      const rad = rr * lump * Math.sqrt(1 - h * h)
      P.add([rx + Math.cos(a) * rad, by + h * rr * 0.75 * lump, rz + Math.sin(a) * rad * 0.8], 4, 0.75 + R() * 0.4)
    }
  }

  addCreatures(P, narrow, sandY)
  return P
}
