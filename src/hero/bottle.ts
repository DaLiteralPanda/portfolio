import * as THREE from 'three'
import { CAM_REST } from './sky'
import { sandHeight, shoreJS } from './beach'
import { DotBuilder, shadeLambert } from './dots'

/**
 * A message in a bottle washed up at the waterline, in dots: a lathed glass bottle (body, shoulder, neck,
 * lip), a cork, and a rolled paper scroll inside that reads brighter and denser than the glass. Built along
 * +Y, then laid on its side, a little tilted and half-sunk in the sand, square to the camera so the
 * silhouette reads. Its dots carry aTag = 1 so the shader can rock, bob and hop it on its own.
 */
const LEN = 0.82 // bottom to the top of the cork, in bottle units

function bottleProfile() {
  const p: [number, number][] = [
    [0.0, 0.0],
    [0.12, 0.0],
    [0.155, 0.02],
    [0.16, 0.06],
    [0.16, 0.4], // body
    [0.15, 0.45],
    [0.12, 0.5], // shoulder
    [0.08, 0.55],
    [0.058, 0.6],
    [0.054, 0.66], // neck
    [0.066, 0.67],
    [0.068, 0.7], // lip
    [0.05, 0.71],
  ]
  return p.map(([r, y]) => new THREE.Vector2(r, y))
}

export type Bottle = {
  geo: THREE.BufferGeometry
  /** resting centre in world space (rock/hop pivot, hit sphere, label anchor) */
  center: THREE.Vector3
  /** the bottle's long axis in world space (it rolls about this) */
  axis: THREE.Vector3
  radius: number
  /** bottle length in world units */
  length: number
  /** body radius in world units (the contact with the sand) */
  bodyRadius: number
}

/** `spot` is a point on the sand; `size` scales the bottle; `density` thins dots on small screens. */
export function buildBottle(spot: THREE.Vector3, size: number, density: number): Bottle {
  const dots = new DotBuilder()
  const g = new THREE.Group()
  // lie it down: +Y (the bottle's axis) → across the view, turned ~20° off square and dipped a touch
  const toCam = new THREE.Vector3(CAM_REST.x - spot.x, 0, CAM_REST.z - spot.z).normalize()
  const across = new THREE.Vector3(-toCam.z, 0, toCam.x) // horizontal, perpendicular to the view
  const axis = across.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(20))
  axis.normalize()
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)
  g.scale.setScalar(size)
  // centre the bottle on the spot, sunk so roughly the lower third is in the sand
  const centerLocal = new THREE.Vector3(0, LEN * 0.45, 0)
  g.position.copy(spot).sub(centerLocal.clone().applyQuaternion(g.quaternion).multiplyScalar(size))
  g.position.y += 0.16 * size // resting on the sand (the sim places it on the surface every frame anyway)
  g.updateMatrixWorld(true)
  const tag = () => 1
  const inv = g.matrixWorld.clone().invert()
  const local = new THREE.Vector3()

  // glass: dim, with a brighter rim where the surface turns away (reads as a glassy edge)
  const glass = new THREE.Mesh(new THREE.LatheGeometry(bottleProfile(), 48))
  g.add(glass)
  g.updateMatrixWorld(true)
  const view = new THREE.Vector3()
  dots.addSurface(glass, Math.round(2600 * density), {
    bright: (p, n) => {
      view.copy(CAM_REST).sub(p).normalize()
      const rim = Math.pow(1 - Math.abs(n.dot(view)), 2.5)
      return (0.32 + 0.75 * rim) * shadeLambert(n, 0.6)
    },
    tag,
  })
  g.remove(glass)
  glass.geometry.dispose()

  // cork
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.1, 20))
  cork.position.set(0, 0.73, 0)
  g.add(cork)
  g.updateMatrixWorld(true)
  dots.addSurface(cork, Math.round(320 * density), { bright: (_p, n) => 0.85 * shadeLambert(n, 0.5), tag })
  g.remove(cork)
  cork.geometry.dispose()

  // the rolled paper scroll inside: brighter and denser, with a few dark "lines" of writing round it
  const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.3, 28, 1, true))
  scroll.position.set(0, 0.23, 0)
  g.add(scroll)
  g.updateMatrixWorld(true)
  dots.addSurface(scroll, Math.round(1500 * density), {
    density: (p) => {
      local.copy(p).applyMatrix4(inv)
      const lines = Math.abs(Math.sin((local.y - 0.23) * 95)) // faint rows of writing
      return 0.55 + 0.45 * lines
    },
    bright: (_p, n) => 1.15 * shadeLambert(n, 0.75),
    tag,
  })
  // the scroll's rolled edge: a bright seam along its length
  const seamA = new THREE.Vector3(0.075, 0.08, 0).applyMatrix4(g.matrixWorld)
  const seamB = new THREE.Vector3(0.075, 0.38, 0).applyMatrix4(g.matrixWorld)
  dots.addLine([seamA, seamB], Math.round(120 * density), { bright: () => 1.3, tag }, 0.006 * size)
  g.remove(scroll)
  scroll.geometry.dispose()

  const center = centerLocal.applyMatrix4(g.matrixWorld)
  return { geo: dots.build(), center, axis, radius: LEN * 0.55 * size, length: LEN * size, bodyRadius: 0.16 * size }
}

// ---------------------------------------------------------------------------------------------------------
// The bottle's motion: a heavy glass bottle on wet sand. A small 2D rigid-body sim on the sand plane
// (position, velocity, yaw) with roll about the long axis following the travel, forced by the same swash the
// ocean shader draws (same phase and runup) with per-wave randomness. Coulomb friction (sliding along its
// axis, rolling resistance across it), static friction so it sits fully still, no springs anywhere: when it
// ends up stranded high on the beach the sand there lets it roll slowly back down under gravity. Vertical
// motion only while water is under it (critically damped). Fixed timestep; one instance lives for the whole
// page (rebased, not recreated, when the screen shape changes), so it never jumps.

const PI2 = Math.PI * 2
const K1 = PI2 / 7.0
const W1 = Math.sqrt(9.8 * K1) * 0.55
const SW_DIR = new THREE.Vector2(0.15, 1).normalize()
const RUNUP = 1.5
const STEP = 1 / 120
const G_SLOPE = 9.8 * 0.11 // gravity along the beach (the sand rises 0.11 per unit up-shore)
/** the ocean shader's swash phase at shore x (keep in step with Ocean.tsx) */
// ---- per-wave swash, identical to the ocean shader's swashAt / waveHash / waveAmpN ----
const fract = (v: number) => v - Math.floor(v)
export function waveHash(n: number, s: number) {
  n = n - 1000 * Math.floor(n / 1000)
  return fract(fract(n * 0.6180339887 + s) * fract(n * 0.7548776662 + s * 1.7) * 13.71 + s * 0.31)
}
export function waveAmpN(n: number) {
  const g = Math.floor(n / 7)
  const k = n - 7 * g
  if (waveHash(g, 0.37) < 0.45) return k < 3 ? 1.15 + 0.25 * waveHash(n, 0.11) : 0.5 + 0.25 * waveHash(n, 0.23)
  return 0.7 + 0.45 * waveHash(n, 0.53)
}
/** warped swash phase at shore x, and the wave number there */
function swashPhaseW(x: number, t: number) {
  const psi0 = K1 * (SW_DIR.x * x + SW_DIR.y * shoreJS(x)) - W1 * t - 0.6
  const psiW = psi0 - 0.55 * Math.sin(0.41 * psi0 + 1.3)
  return { psiW, n: Math.floor((psiW + Math.PI * 0.5) / PI2) }
}
/** the wave reaching shore x at time t: its number, size (≈0.5–1.4) and lean (−1..1) */
export function waveAt(x: number, t: number) {
  const { n } = swashPhaseW(x, t)
  return { n, amp: waveAmpN(n), lean: (waveHash(n, 0.71) - 0.5) * 2 }
}
const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}

/** The hero's shared clock (seconds), advanced by Ocean, so the bottle, its trail and the swash agree. */
export const heroClock = { t: 0 }

/**
 * Hit test for the bottle in client pixels, set by BeachProps each frame. Hero's pointerdown asks it first so a
 * press (or tap) on the bottle never dents the water underneath.
 */
export const bottleHit = { test: (_x: number, _y: number) => false }

/** The track the bottle leaves in the sand: a ring buffer of path points (read by the sand shader, which
 * thins the sand in the channel) and the ridge-dot layer (BottleTrack in BeachProps). */
export const TRAIL_N = 48
export const bottleTrail = {
  /** (x, z, time laid, half-width); time < 0 = empty / erased */
  pts: Array.from({ length: TRAIL_N }, () => new THREE.Vector4(0, 0, -99, 0)),
  /** direction of travel at each point (unit x, z) */
  dir: Array.from({ length: TRAIL_N }, () => new THREE.Vector2(1, 0)),
  /** channel half-width in world units */
  width: { value: 0.1 },
  /** bumped whenever a point is added or erased (the ridge layer re-uploads) */
  version: 0,
}

/** swash run-up (above the shoreline) at shore position x and time t, exactly as the ocean shader draws it */
export function runupAtX(x: number, t: number) {
  const { psiW, n } = swashPhaseW(x, t)
  const lean = (waveHash(n, 0.71) - 0.5) * 2
  const shape = 1 + 0.18 * lean * Math.sin(x * 0.06) + 0.06 * Math.sin(x * 0.9 + n * 2.3) + 0.04 * Math.sin(x * 2.1 + n * 1.1)
  return RUNUP * waveAmpN(n) * shape * Math.pow(0.5 + 0.5 * Math.sin(psiW), 1.6)
}

export class BottleSim {
  x = 0
  z = 0
  vx = 0
  vz = 0
  yaw = 0 // relative to the current rest pose's axis
  yawV = 0
  roll = 0
  lift = 0 // buoyancy, above the resting contact
  liftV = 0
  hopY = 0
  hopV = 0
  /** for checks: at rest / wet this step, height of its lowest point above the sand */
  resting = true
  wet = 0
  clearance = 0
  private acc = 0
  private trailHead = 0
  private trailX = 0
  private trailZ = 0
  readonly matrix = new THREE.Matrix4()
  readonly center = new THREE.Vector3()
  private rest = new THREE.Vector3()
  private axis0 = new THREE.Vector3()
  private len = 1
  private rad = 0.1
  private readonly q = new THREE.Quaternion()
  private readonly qa = new THREE.Quaternion()
  private readonly m1 = new THREE.Matrix4()
  private readonly yAxis = new THREE.Vector3(0, 1, 0)
  private seat = 1

  constructor(b: Bottle) {
    this.adopt(b)
    this.x = b.center.x
    this.z = b.center.z
    this.trailX = this.x
    this.trailZ = this.z
    this.compose()
  }

  private adopt(b: Bottle) {
    this.rest.copy(b.center)
    this.axis0.copy(b.axis).setY(0).normalize()
    this.len = b.length
    this.rad = b.bodyRadius
    bottleTrail.width.value = b.bodyRadius * 1.1
  }

  /** a rebuilt bottle (new screen shape): keep it exactly where it is and facing the same way */
  rebase(b: Bottle) {
    const ang = (v: THREE.Vector3) => Math.atan2(-v.z, v.x)
    const before = ang(this.axis0)
    this.adopt(b)
    this.yaw += before - ang(this.axis0)
    this.compose()
  }

  /** a click: one small hop with a little kick and turn, landing without a bounce */
  hop() {
    if (this.hopY > 0) return
    this.hopV = 1.1
    const a = Math.random() * PI2
    this.vx += Math.cos(a) * 0.3
    this.vz += Math.sin(a) * 0.3
    this.yawV += (Math.random() - 0.5) * 3
  }

  update(dt: number, t: number) {
    this.acc += Math.min(dt, 0.1)
    let n = 0
    while (this.acc >= STEP && n++ < 24) {
      this.step(t - this.acc)
      this.acc -= STEP
    }
    this.compose()
  }

  /** the bottle's horizontal long axis now */
  private axisNow() {
    const c = Math.cos(this.yaw), sn = Math.sin(this.yaw)
    const ax = this.axis0.x * c + this.axis0.z * sn
    const az = -this.axis0.x * sn + this.axis0.z * c
    const l = Math.hypot(ax, az) || 1
    return [ax / l, az / l]
  }

  private step(t: number) {
    const { x, z } = this
    // shore frame: up-shore normal (towards land), along-shore tangent
    const ds = (shoreJS(x + 0.05) - shoreJS(x - 0.05)) / 0.1
    let nx = -ds, nz = 1
    const nl = Math.hypot(nx, nz)
    nx /= nl
    nz /= nl
    const tx = nz, tz = -nx
    // the visible swash at the bottle (same phase and run-up as the shader)
    const run = runupAtX(x, t)
    const runV = (runupAtX(x, t + 0.04) - run) / 0.04
    const d = z - shoreJS(x)
    const depth = Math.max(0, run - d)
    const wet = Math.min(1, depth / 0.06)
    this.wet = wet
    // this wave's character comes from the same per-wave values the water is drawn with: the bigger the
    // wave, the harder the push; its lean sets the push direction (±25°)
    const wv = waveAt(x, t)
    const wave = wv.n
    const strength = 0.3 + 0.75 * wv.amp
    const ang = wv.lean * THREE.MathUtils.degToRad(25)
    const ca = Math.cos(ang), sa = Math.sin(ang)
    const fnx = nx * ca + tx * sa, fnz = nz * ca + tz * sa // this wave's push direction

    const [ax, az] = this.axisNow()
    const px = -az, pz = ax // rolling direction (across the long axis)

    let fx = 0, fz = 0
    // water velocity: the swash front's speed, shoreward on the run-up, seaward (a bit weaker) on the backwash
    const u = runV > 0 ? runV * strength : runV * 0.75 * strength
    const ux = fnx * u, uz = fnz * u
    if (wet > 0) {
      const k = 5 * wet
      fx += (ux - this.vx) * k
      fz += (uz - this.vz) * k
      // the flow turns it broadside (axis across the flow), as bottles do
      const ul = Math.hypot(ux - this.vx, uz - this.vz)
      if (ul > 0.05) {
        const fdx = (ux - this.vx) / ul, fdz = (uz - this.vz) / ul
        const along = ax * fdx + az * fdz // 0 when broadside
        const cross = ax * fdz - az * fdx
        this.yawV += -along * cross * ul * wet * 6 * STEP // ~ −sin 2θ
        this.yawV += (hash(wave + 9.7) - 0.5) * ul * wet * 2 * STEP
      }
    }
    // gravity down the beach: on wet or damp sand (and anywhere above the usual reach, so it can never get
    // stranded for good); a rolling cylinder gets 2/3 of it across its axis, a sliding one far less
    // out of the water anywhere above the lower swash zone it keeps working back down the slope; it only
    // beds down just above the waterline, where nearly every wave reaches it
    const REST_D = 0.25
    const damp = d < REST_D ? 1 : 0
    const stranded = wet === 0 && d >= REST_D
    if (stranded) {
      // high and dry: it always works its way back down (whatever way it lies), swinging side-on to the
      // slope as it goes so it can roll; it can't stay up here
      fx -= nx * G_SLOPE * 0.5
      fz -= nz * G_SLOPE * 0.5
      const th = Math.atan2(-az, ax) - Math.atan2(-tz, tx)
      this.yawV += -Math.sin(2 * th) * 2 * STEP
    } else if (wet > 0 || damp) {
      const gRoll = -(nx * px + nz * pz) * G_SLOPE * (2 / 3)
      fx += px * gRoll
      fz += pz * gRoll
    }
    // past the waterline the surf keeps floating it back in (it never drifts out to sea)
    if (d < 0) {
      fx += nx * -d * 12
      fz += nz * -d * 12
    }
    // and a gentle, continuous lean back along the shore past ~1.5 lengths from its patch, so it never
    // drifts into the name, the umbrella or the mat
    const alongOff = (x - this.rest.x) * tx + (z - this.rest.z) * tz
    const side = Math.max(0, Math.abs(alongOff) - this.len * 1.2)
    if (side > 0) {
      fx -= tx * Math.sign(alongOff) * side * 5
      fz -= tz * Math.sign(alongOff) * side * 5
    }
    // friction (per unit mass): rolling resistance across the axis, sliding friction along it
    const vRoll = this.vx * px + this.vz * pz
    const vSlide = this.vx * ax + this.vz * az
    // out of the water, the low friction is only for the way back down: coasting up the beach it digs in
    const returning = stranded && this.vx * nx + this.vz * nz <= 0.02
    const muRoll = wet > 0 ? 0.25 : returning ? 0.3 : 0.9
    const muSlide = wet > 0 ? 1.0 : returning ? 0.35 : 3.0
    const speed = Math.hypot(this.vx, this.vz)
    const applied = Math.hypot(fx, fz)
    // static friction: on damp sand within reach it sits still until the next wave arrives
    if (speed < 0.012 && this.hopY <= 0 && applied < (wet > 0 ? 0.25 : stranded ? 0 : 0.75)) {
      this.vx = 0
      this.vz = 0
      this.resting = true
    } else {
      this.resting = false
      this.vx += fx * STEP
      this.vz += fz * STEP
      const dr = Math.min(Math.abs(vRoll), muRoll * STEP) * Math.sign(vRoll)
      const dsl = Math.min(Math.abs(vSlide), muSlide * STEP) * Math.sign(vSlide)
      this.vx -= px * dr + ax * dsl
      this.vz -= pz * dr + az * dsl
    }
    const mx = this.vx * STEP, mz = this.vz * STEP
    this.x += mx
    this.z += mz
    // pushed broadside it rolls: spin = distance across the axis / radius
    this.roll += (mx * px + mz * pz) / this.rad
    // yaw: damped; pushed end-on it slides and swings a little
    this.yawV *= Math.exp(-(wet > 0 ? 2.5 : stranded ? 3 : 8) * STEP)
    this.yaw += this.yawV * STEP
    // seat and buoyancy: on dry sand its lowest point is on the surface; by the water it settles in a touch (4%),
    // and with water over it lifts a little; critically damped, no bounce
    this.seat += (((wet > 0 || damp) && d < 0.35 ? 0.96 : 1) - this.seat) * Math.min(1, 3 * STEP) // a 4% seat, only by the water
    // it only floats once the water is deep enough to bear it (a thin film just wets it)
    const liftT = Math.max(0, Math.min(depth, 0.2) - this.rad * 0.6) * 0.6
    const w = 9
    this.liftV += (w * w * (liftT - this.lift) - 2 * w * this.liftV) * STEP
    this.lift = Math.max(0, this.lift + this.liftV * STEP)
    if (this.hopY > 0 || this.hopV > 0) {
      this.hopV -= 9.8 * STEP
      this.hopY += this.hopV * STEP
      if (this.hopY <= 0) {
        this.hopY = 0
        this.hopV = 0
      }
    }
    // the track: laid whenever it moves in contact with the sand, either way (backwash included); not while
    // floating or hopping
    const tw = bottleTrail.width.value
    const moved = Math.hypot(this.x - this.trailX, this.z - this.trailZ)
    const touching = this.lift < 0.004 && this.hopY <= 0 && d > -0.05
    if (touching && moved > tw * 0.7) {
      const dx = (this.x - this.trailX) / moved, dz = (this.z - this.trailZ) / moved
      this.trailX = this.x
      this.trailZ = this.z
      // rolling (travel across its axis) presses a broad, shallow impression the bottle's length wide;
      // sliding cuts a narrow groove its body wide. w = the track's half-width
      const [bax, baz] = this.axisNow()
      const rolling = Math.abs(dx * bax + dz * baz) < 0.6
      bottleTrail.pts[this.trailHead].set(this.x, this.z, t, rolling ? this.len * 0.42 : tw)
      bottleTrail.dir[this.trailHead].set(dx, dz)
      this.trailHead = (this.trailHead + 1) % TRAIL_N
      bottleTrail.version++
    } else if (!touching) {
      // floating or in the air: the next track starts where it touches down again
      this.trailX = this.x
      this.trailZ = this.z
    }
  }

  private compose() {
    // its lowest point sits on the sand surface (radius × seat above it), plus buoyancy and the hop
    const y = sandHeight(this.x, this.z) + this.rad * this.seat + this.lift + this.hopY
    this.clearance = y - this.rad - sandHeight(this.x, this.z)
    this.center.set(this.x, y, this.z)
    // rest pose → roll about its axis → turn (yaw) → move
    this.qa.setFromAxisAngle(this.axis0, this.roll)
    this.q.setFromAxisAngle(this.yAxis, this.yaw).multiply(this.qa)
    this.matrix.makeTranslation(-this.rest.x, -this.rest.y, -this.rest.z)
    this.m1.makeRotationFromQuaternion(this.q)
    this.matrix.premultiply(this.m1)
    this.m1.makeTranslation(this.x, y, this.z)
    this.matrix.premultiply(this.m1)
  }
}

/**
 * Wipe track points once the NEXT run-up's leading edge passes over them after they were laid (call once a
 * frame). The backwash film a bottle slides through doesn't count: only a rising swash front does.
 */
export function washTrail(t: number) {
  for (const p of bottleTrail.pts) {
    if (p.z < 0) continue
    const d = p.y - shoreJS(p.x)
    const run = runupAtX(p.x, t)
    const rising = runupAtX(p.x, t + 0.04) > run
    if (t - p.z > 10 || (rising && t - p.z > 0.3 && Math.abs(run - d) < 0.08)) {
      p.z = -99
      bottleTrail.version++
    }
  }
}
