import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { devExpose } from '../lib/devExpose'
import { heroScroll, pointer } from '../lib/pointer'
import { downloadResume } from './ResumeDownload'
import { CANOPY_H, CANOPY_SCALE, PROP_SCALE, UMBRELLA, bottleSpot, sandHeight } from './beach'
import { BottleSim, bottleHit, buildBottle, heroClock } from './bottle'
import { bottleLabel } from './BottleLabel'
import { DotBuilder, shadeLambert } from './dots'

/**
 * Objects on the beach, made of the same dots as the sand: a striped umbrella (scalloped canopy, 8 ribs,
 * tilted pole), a striped mat under it, and a message in a bottle washed up at the waterline (bottle.ts).
 * Stripes are dot density + brightness. The canopy edge flutters; a click on the umbrella gives it a small
 * damped jiggle. The bottle is pushed about by the swash (BottleSim); a click makes it hop and downloads the
 * resume. Add more props by building them with DotBuilder.
 */

const R = 1.05 * CANOPY_SCALE // canopy radius (only the canopy is enlarged)
const H = 0.34 * CANOPY_SCALE // canopy rise, same cone shape
// the apex stays where it always was, so the pole keeps its exact height
const APEX = CANOPY_H + 0.34
const PANELS = 8

/** Scalloped, shallow cone: droops between ribs, edge pulled in between ribs. Apex at (0, APEX, 0). */
function canopyGeometry() {
  const SEG = 96
  const RINGS = 12
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= RINGS; i++) {
    const r = i / RINGS
    for (let j = 0; j <= SEG; j++) {
      const th = (j / SEG) * Math.PI * 2
      const scal = 0.5 - 0.5 * Math.cos(PANELS * th) // 0 on a rib, 1 mid-panel
      const re = R * (1 - 0.07 * scal) * r
      const y = APEX - H * r - 0.07 * CANOPY_SCALE * scal * r * r
      pos.push(re * Math.cos(th), y, re * Math.sin(th))
    }
  }
  for (let i = 0; i < RINGS; i++)
    for (let j = 0; j < SEG; j++) {
      const a = i * (SEG + 1) + j
      const b = a + SEG + 1
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** A thin beach mat with slightly curled corners. Local: x ∈ [-0.5, 0.5], z ∈ [-0.95, 0.95]. */
function matGeometry() {
  const g = new THREE.PlaneGeometry(1.0, 1.9, 20, 36)
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position as THREE.BufferAttribute
  const ss = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    const curl = ss(0.78, 1, Math.abs(x) / 0.5) * ss(0.82, 1, Math.abs(z) / 0.95)
    p.setY(i, 0.06 * curl + 0.008 * Math.sin(z * 7))
  }
  g.computeVertexNormals()
  return g
}

const vert = /* glsl */ `
uniform float uTime;
uniform float uIntro;
uniform float uSize;
uniform float uJig;
uniform float uBaseY;
attribute float aBright;
attribute float aFlutter;
attribute float aPhase;
attribute float aSize;
attribute float aTag;     // 1 = the bottle
uniform mat4 uBottleM;    // the bottle's pose from its sim (BottleSim): rest pose → now
attribute float aRand;
attribute vec3 aScatter;
varying float vAlpha;
void main(){
  vec3 p = position;
  // the canopy edge flutters: ripples run round the scallops, plus a slow lift
  p.y += aFlutter * 1.2 * (0.028 * sin(uTime * 6.5 + aPhase * 8.0 + aRand * 0.8) + 0.016 * sin(uTime * 2.3 + aPhase * 3.0));
  // click jiggle: a damped sway that grows with height up the pole
  float hgt = clamp((position.y - uBaseY) / 2.7, 0.0, 1.0);
  float j = uJig >= 0.0 ? sin(uJig * 26.0) * exp(-uJig * 4.0) : 0.0;
  float notBottle = 1.0 - aTag;
  p.x += j * 0.12 * hgt * notBottle;
  p.z += j * 0.05 * hgt * notBottle;
  // the bottle moves as its sim says (drift, turn, roll, float, hop)
  if (aTag > 0.5) p = (uBottleM * vec4(p, 1.0)).xyz;
  // load-in, same as the sand
  float k = clamp((uIntro - aRand * 0.35) / 0.65, 0.0, 1.0);
  k = 1.0 - pow(1.0 - k, 3.0);
  vec3 pos = mix(aScatter, p, k);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z;
  float fog = smoothstep(46.0, 9.0, dist) * smoothstep(1.2, 4.5, dist);
  vAlpha = (aBright * 0.6 + (1.0 - k) * 0.5) * fog;
  gl_PointSize = clamp(uSize * 0.7 * aSize * (0.55 + aRand * 0.9) / dist, 1.0, uSize * 0.22);
}
`
const frag = /* glsl */ `
varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(vec3(1.0), smoothstep(0.5, 0.15, d) * vAlpha);
}
`

function buildProps(scale: number) {
  const dots = new DotBuilder()

  // umbrella, in its own (tilted) frame
  const umbrella = new THREE.Group()
  umbrella.position.copy(UMBRELLA)
  umbrella.rotation.set(-0.05, 0.3, 0.13)
  umbrella.scale.setScalar(1.25 * PROP_SCALE)
  umbrella.updateMatrixWorld(true)
  const inv = umbrella.matrixWorld.clone().invert()
  const local = (p: THREE.Vector3) => p.clone().applyMatrix4(inv)
  const panel = (p: THREE.Vector3) => {
    const l = local(p)
    const th = (Math.atan2(l.z, l.x) + Math.PI * 2) % (Math.PI * 2)
    return (Math.floor(th / ((Math.PI * 2) / PANELS)) + 1) % 2 // +1: a bright panel faces the camera
  }
  const canopy = new THREE.Mesh(canopyGeometry())
  umbrella.add(canopy)
  umbrella.updateMatrixWorld(true)
  dots.addSurface(canopy, Math.round(3600 * CANOPY_SCALE * CANOPY_SCALE * scale), {
    density: (p) => (panel(p) ? 1 : 0.62),
    bright: (p, n) => (panel(p) ? 1 : 0.6) * shadeLambert(n, 0.5),
    flutter: (p) => {
      const l = local(p)
      return Math.pow(Math.hypot(l.x, l.z) / R, 2)
    },
    phase: (p) => {
      const l = local(p)
      return Math.atan2(l.z, l.x)
    },
  })
  canopy.geometry.dispose()

  // 8 ribs just under the canopy, and the pole into the sand
  const w = (v: THREE.Vector3) => v.applyMatrix4(umbrella.matrixWorld)
  for (let k = 0; k < PANELS; k++) {
    const th = (k / PANELS) * Math.PI * 2
    const a = w(new THREE.Vector3(0, APEX - 0.015, 0))
    const b = w(new THREE.Vector3(R * 0.98 * Math.cos(th), APEX - H - 0.02, R * 0.98 * Math.sin(th)))
    dots.addLine([a, b], Math.round(55 * CANOPY_SCALE * scale), {
      bright: () => 0.95,
      flutter: (p) => Math.pow(p.distanceTo(a) / R, 2),
      phase: () => th,
    })
  }
  // pole: ~4.5x the dots per unit length of before, and a thicker spread so it reads as a solid pole
  dots.addLine(
    [w(new THREE.Vector3(0, -0.25, 0)), w(new THREE.Vector3(0, APEX + 0.08, 0))],
    Math.round(170 * 4.5 * PROP_SCALE * scale),
    { bright: () => 0.75 },
    0.045,
  )

  // mat: flat on the sand, beside the pole, roughly following the slope
  const mat = new THREE.Mesh(matGeometry())
  const toCam = new THREE.Vector2(-9 - UMBRELLA.x, 3.4 - UMBRELLA.z).normalize() // camera rest position (Ocean POSE_A)
  const mx = UMBRELLA.x + toCam.x * 1.0
  const mz = UMBRELLA.z + toCam.y * 1.0
  mat.position.set(mx, sandHeight(mx, mz) + 0.05, mz)
  mat.rotation.set(-0.11, Math.atan2(-toCam.y, toCam.x), 0)
  mat.scale.setScalar(1.2 * PROP_SCALE)
  mat.updateMatrixWorld(true)
  const matInv = mat.matrixWorld.clone().invert()
  const stripe = (p: THREE.Vector3) => Math.floor(((p.clone().applyMatrix4(matInv).x + 0.5) * 7) % 2)
  dots.addSurface(mat, Math.round(1700 * PROP_SCALE * PROP_SCALE * scale), {
    density: (p) => (stripe(p) ? 1 : 0.5),
    bright: (p, n) => (stripe(p) ? 0.85 : 0.35) * shadeLambert(n, 0.55),
  })
  mat.geometry.dispose()

  return dots.build()
}

export default function BeachProps({ still = false }: { still?: boolean }) {
  const { gl, size } = useThree()
  const mobile = size.width < 700
  const geo = useMemo(() => buildProps(mobile ? 0.6 : 1), [mobile])
  // the bottle is its own geometry, rebuilt in its aspect-dependent spot when the screen shape changes
  const aspectKey = Math.round((size.width / Math.max(1, size.height)) * 20) / 20
  const bottle = useMemo(() => {
    const { pos, scale } = bottleSpot(aspectKey, mobile)
    return buildBottle(pos, scale, mobile ? 0.7 : 1)
  }, [aspectKey, mobile])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uIntro: { value: still ? 1 : 0 },
          uSize: { value: 22 * gl.getPixelRatio() },
          uJig: { value: -1 },
          uBaseY: { value: UMBRELLA.y },
          uBottleM: { value: new THREE.Matrix4() },
        },
      }),
    [gl, still],
  )
  useEffect(() => devExpose('props', mat), [mat])
  const camera = useThree((s) => s.camera)
  useEffect(() => devExpose('camera', camera), [camera])
  // one sim for the life of the component: a rebuilt bottle (new screen shape) is rebased, never reset
  const simRef = useRef<BottleSim | null>(null)
  if (!simRef.current) simRef.current = new BottleSim(bottle)
  const sim = simRef.current
  useEffect(() => {
    sim.rebase(bottle)
    return () => bottle.geo.dispose()
  }, [bottle, sim])
  useEffect(() => devExpose('bottle', sim), [sim])
  useEffect(
    () => () => {
      geo.dispose()
      mat.dispose()
    },
    [geo, mat],
  )

  const ray = useMemo(() => new THREE.Raycaster(), [])
  const getState = useThree((s) => s.get)
  const ndc = useMemo(() => new THREE.Vector2(), [])
  const hitSphere = useMemo(() => new THREE.Sphere(UMBRELLA.clone().setY(UMBRELLA.y + APEX * 1.1), 1.2 * CANOPY_SCALE), [])
  const bottleSphere = useMemo(() => new THREE.Sphere(bottle.center.clone(), bottle.radius), [bottle])
  const st = useRef({ time: still ? 14 : 0, intro: still ? 1 : 0, jig: -1, presses: pointer.presses, hover: false, settled: false })
  const labelV = useMemo(() => new THREE.Vector3(), [])
  const labelP = useRef<THREE.Vector3 | null>(null) // smoothed anchor, so the label doesn't jitter (kept across rebuilds)
  /**
   * Is this client point over the bottle? Tested in screen space: the projected bounding sphere, but never
   * smaller than a 44px finger target, so a tap on a phone (where the bottle is tiny) lands.
   */
  const bottleV = useMemo(() => new THREE.Vector3(), [])
  const bottleEdge = useMemo(() => new THREE.Vector3(), [])
  const camRight = useMemo(() => new THREE.Vector3(), [])
  const hitAt = (cam: THREE.Camera, el: HTMLElement, cx: number, cy: number) => {
    const r = el.getBoundingClientRect()
    if (r.width < 1) return false
    bottleV.copy(bottleSphere.center).project(cam)
    if (bottleV.z > 1) return false
    camRight.setFromMatrixColumn(cam.matrixWorld, 0)
    bottleEdge.copy(bottleSphere.center).addScaledVector(camRight, bottleSphere.radius).project(cam)
    const px = ((bottleV.x + 1) / 2) * r.width + r.left
    const py = ((1 - bottleV.y) / 2) * r.height + r.top
    const rad = Math.max(22, (Math.abs(bottleEdge.x - bottleV.x) / 2) * r.width)
    return Math.hypot(cx - px, cy - py) <= rad
  }
  const lastClient = useRef({ x: -1e4, y: -1e4 })
  const overBottle = (cam: THREE.Camera) => {
    if (!pointer.inside) return false
    return hitAt(cam, getState().gl.domElement, lastClient.current.x, lastClient.current.y)
  }
  // leave no pointer cursor behind
  useEffect(() => () => void (document.body.style.cursor = ''), [])
  // click on the bottle: a hop, and the resume downloads. Done in the click handler itself (a user gesture),
  // not the render loop, so the browser lets the download through.
  useEffect(() => {
    const move = (e: PointerEvent) => void (lastClient.current = { x: e.clientX, y: e.clientY })
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', move, { capture: true })
    bottleHit.test = (x, y) => st.current.settled && hitAt(getState().camera, getState().gl.domElement, x, y)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', move, { capture: true })
      bottleHit.test = () => false
    }
  })
  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.button !== 0 || !st.current.settled) return
      if ((e.target as Element | null)?.closest?.('a, button')) return
      if (!hitAt(getState().camera, getState().gl.domElement, e.clientX, e.clientY)) return
      if (!still) sim.hop()
      downloadResume()
    }
    window.addEventListener('click', click)
    return () => window.removeEventListener('click', click)
  })

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = st.current
    const u = mat.uniforms
    if (!still) {
      s.time += dt
      s.intro = Math.min(1, s.intro + dt / 2.0)
    }
    // the bottle is the one hover exception: just the pointer cursor, nothing moves
    const settled = s.intro > 0.95 && heroScroll.progress < 0.05
    s.settled = settled
    const hover = settled && overBottle(state.camera)
    if (hover !== s.hover) {
      s.hover = hover
      document.body.style.cursor = hover ? 'pointer' : ''
    }
    if (pointer.presses !== s.presses) {
      s.presses = pointer.presses
      // click on the umbrella: jiggle (a press on the bottle is handled by the click listener)
      if (!(settled && overBottle(state.camera))) {
        ndc.set(pointer.x, pointer.y)
        ray.setFromCamera(ndc, state.camera)
        if (!still && pointer.inside && ray.ray.intersectsSphere(hitSphere)) s.jig = 0
      }
    }
    if (s.jig >= 0) s.jig = s.jig > 2 ? -1 : s.jig + dt
    // the bottle: stepped once it has landed (reduced motion: it stays put)
    if (!still && s.intro >= 1) sim.update(rawDt, heroClock.t)
    u.uBottleM.value.copy(sim.matrix)
    bottleSphere.center.copy(sim.center)
    u.uTime.value = s.time
    u.uIntro.value = s.intro
    u.uJig.value = s.jig
    u.uSize.value = 22 * state.gl.getPixelRatio()

    // the HTML label: pinned beside the bottle (projected each frame, written straight to the element),
    // fading in after the load-in and out with the hero as the dive begins
    const el = bottleLabel.el
    if (el) {
      if (!labelP.current) labelP.current = sim.center.clone()
      labelP.current.lerp(sim.center, 1 - Math.exp(-Math.min(rawDt, 0.1) * 30))
      labelV.copy(labelP.current).project(state.camera)
      const x = ((labelV.x + 1) / 2) * state.size.width
      const y = ((1 - labelV.y) / 2) * state.size.height
      const p = heroScroll.progress
      const fade = THREE.MathUtils.smoothstep(s.intro, 0.85, 1) * (1 - THREE.MathUtils.smoothstep(p, 0.12, 0.45))
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
      // near the right edge (narrow screens) the label goes up and to the left of the bottle instead
      const w = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0
      el.classList.toggle('is-left', x + 22 + w > state.size.width - 12)
      el.style.opacity = fade.toFixed(3)
      el.style.visibility = fade < 0.01 || labelV.z > 1 ? 'hidden' : 'visible'
    }
  })

  return (
    <>
      <points geometry={geo} material={mat} frustumCulled={false} />
      <points geometry={bottle.geo} material={mat} frustumCulled={false} />
    </>
  )
}
