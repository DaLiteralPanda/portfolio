import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { devExpose } from '../lib/devExpose'
import { SNOISE } from '../lib/glsl'
import { HORIZON_Y, SUN, SUN_R, facingBasis } from './sky'

/**
 * A setting sun made of dots, alive rather than a stamp:
 *  - core: dense, near-solid, crisp circular limb, brightest low down; dots boil (curl-noise churn) and the
 *    limb shimmers
 *  - heat haze: near the horizon the disc is sliced into a few bands that wobble sideways and thin out
 *  - sinks over ~40 s, then fades out, rises back below the horizon and fades in (no pop)
 *  - sky: a broad glow of sparse dots that's densest at the horizon and fades upward, plus long thin
 *    cloud streaks at sun height, lit from below, drifting slowly
 * The glitter path and sun-facing crest highlights are in the ocean shader.
 */
const PERIOD = 40

const vert = /* glsl */ `
attribute vec2 aP;      // position in sun radii, in the plane facing the camera
attribute float aRand;
attribute float aKind;  // 0 core, 1 limb, 2 sky glow, 3 cloud streak
uniform vec3 uCenter;   // sun centre at rest (on the horizon)
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uR;
uniform float uTime;
uniform float uSink;    // world units the sun has sunk
uniform float uFade;
uniform float uClipY;
uniform float uIntro;
uniform float uPx;
varying float vAlpha;
${SNOISE}
void main(){
  vec2 q = aP;
  float t = uTime;
  float a = 0.0;
  float size = 1.0;
  vec3 base = uCenter;
  bool isSun = aKind < 1.5;
  if (isSun){
    base.y -= uSink;
    float r = length(q);
    if (aKind < 0.5){
      // boiling: curl-like churn, strongest mid-disc, none at the limb
      float k = (1.0 - r * r) * 0.06;
      q += k * vec2(snoise(vec3(q * 2.6, t * 0.18)), snoise(vec3(q * 2.6 + 9.0, t * 0.18)));
      a = (0.34 + 0.12 * snoise(vec3(q * 4.0, t * 0.3))) * (1.0 - 0.45 * r * r);
    } else {
      // limb shimmer
      float ang = atan(q.y, q.x);
      q *= 1.0 + 0.012 * snoise(vec3(cos(ang) * 3.0, sin(ang) * 3.0, t * 0.9));
      a = 0.3;
    }
    a += 0.14 * smoothstep(0.2, -1.0, q.y); // brightest low down
    a = min(a, 0.62);
    size = 1.7;
  } else if (aKind < 2.5){
    a = 0.16 + 0.1 * snoise(vec3(q * 0.6, t * 0.05));
    size = 1.1;
  } else {
    // cloud bands drift sideways and wrap (speed varies smoothly with height, so each band moves as one and
    // doesn't smear apart), with a slight per-dot shimmer; they fade in and out of the sun's glow as they pass
    q.x = mod(q.x + t * 0.03 * (0.8 + 0.5 * sin(aP.y * 4.0)) + 7.0, 14.0) - 7.0;
    q.x += 0.02 * sin(t * 0.7 + aRand * 6.2832);
    a = 0.22 + 0.2 * aRand;
    size = 1.1;
  }
  vec3 wp = base + (uRight * q.x + uUp * q.y) * uR;
  float h = (wp.y - uClipY) / uR; // height above the horizon, in sun radii

  if (isSun){
    // heat haze: a few bands near the horizon, wobbling sideways, gaps widening as it sinks
    float zone = 1.0 - smoothstep(0.0, 0.62, h);
    // warp the band grid so bands come out uneven, and let it creep slowly
    float hw = h + 0.06 * sin(h * 17.0 + 1.3) + 0.03 * snoise(vec3(h * 5.0, q.x * 0.6, t * 0.07));
    float bandH = 0.1;
    float band = floor(hw / bandH);
    float r1 = fract(sin(band * 12.9898) * 43758.5453);
    float r2 = fract(sin(band * 78.233) * 12345.678);
    float r3 = fract(sin(band * 39.425) * 24634.633);
    float sinkK = clamp(uSink / (uR * 1.1), 0.0, 1.0);
    float gap = zone * (0.1 + 0.6 * r1) * mix(1.0, 1.5, sinkK);
    a *= step(gap, fract(hw / bandH));
    // a few bands break into segments
    float seg = step(0.45, r2) * step(fract(q.x * (0.9 + 2.2 * r3) + r1 * 5.0 + t * 0.02), 0.3 + 0.25 * r1);
    a *= 1.0 - seg * zone;
    // each band drifts sideways at its own pace
    wp += uRight * sin(t * (0.35 + 0.6 * r2) + r3 * 6.28) * (0.04 + 0.1 * r1) * uR * zone;
    a *= uFade;
  } else {
    // the sky glows most near the horizon and near the sun's bearing
    float near = exp(-(q.x * q.x) / 5.0 - max(h, 0.0) * max(h, 0.0) / 1.6);
    a *= exp(-max(h, 0.0) * 1.0) * (0.25 + 0.75 * near);
    if (aKind > 2.5) a *= near * 1.4; // cloud bands fade with distance from the sun
    a *= 0.5 + 0.5 * uFade;
  }
  a *= smoothstep(0.0, 0.04, h); // nothing below the horizon
  vAlpha = a * uIntro;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  gl_PointSize = uPx * size * (0.75 + aRand * 0.6);
}
`
const frag = /* glsl */ `
varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(vec3(1.0), smoothstep(0.5, 0.1, d) * vAlpha);
}
`

function gauss() {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())
}

export default function Sunset({ still = false }: { still?: boolean }) {
  const { gl, size } = useThree()
  const mobile = size.width < 700
  const basis = useMemo(() => facingBasis(SUN), [])

  const geo = useMemo(() => {
    const k = mobile ? 0.4 : 1
    const P: number[] = []
    const K: number[] = []
    const push = (x: number, y: number, kind: number) => {
      P.push(x, y)
      K.push(kind)
    }
    // core: uniform over the disc → near-solid
    for (let i = 0; i < 26000 * k; i++) {
      const a = Math.random() * Math.PI * 2
      const r = Math.pow(Math.random(), 0.62) * 0.98
      push(Math.cos(a) * r, Math.sin(a) * r, 0)
    }
    // limb: a crisp ring
    for (let i = 0; i < 1500 * k; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 0.95 + Math.random() * 0.06
      push(Math.cos(a) * r, Math.sin(a) * r, 1)
    }
    // sky glow: sparse, densest at the horizon and near the sun
    for (let n = 0; n < 14000 * k; ) {
      const x = (Math.random() - 0.5) * 14
      const y = Math.random() * 3.5
      if (Math.random() < Math.exp(-y / 0.9) * (0.35 + 0.65 * Math.exp(-(x * x) / 9))) {
        push(x, y, 2)
        n++
      }
    }
    // cloud bands: a few soft, broad bands near the sun, lit from below
    const bands = 5
    for (let b = 0; b < bands; b++) {
      const cx = (Math.random() - 0.5) * 3.5
      const cy = 0.35 + b * 0.28 + Math.random() * 0.12
      const len = 2.2 + Math.random() * 2.2
      const th = 0.06 + Math.random() * 0.08
      const n = Math.round(1500 * k * len)
      for (let i = 0; i < n; i++) {
        const u = Math.random() * 2 - 1
        const taper = 1 - u * u
        push(cx + (u * len) / 2, cy + gauss() * th * taper, 3)
      }
    }
    const n = K.length
    const rnd = new Float32Array(n)
    for (let i = 0; i < n; i++) rnd[i] = Math.random()
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('aP', new THREE.Float32BufferAttribute(P, 2))
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 1))
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1))
    return g
  }, [mobile])

  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uCenter: { value: SUN.clone() },
          uRight: { value: basis.right },
          uUp: { value: basis.up },
          uR: { value: SUN_R },
          uTime: { value: 0 },
          uSink: { value: 0 },
          uFade: { value: 1 },
          uClipY: { value: HORIZON_Y },
          uIntro: { value: still ? 1 : 0 },
          uPx: { value: 1.4 * gl.getPixelRatio() },
        },
      }),
    [basis, gl, still],
  )
  useEffect(() => devExpose('sunset', mat), [mat])
  useEffect(
    () => () => {
      geo.dispose()
      mat.dispose()
    },
    [geo, mat],
  )

  const st = useRef({ time: still ? PERIOD * 0.3 : 0, intro: still ? 1 : 0 })
  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = st.current
    if (!still) {
      s.time += dt
      s.intro = Math.min(1, s.intro + dt / 2.5)
    }
    const u = mat.uniforms
    u.uTime.value = s.time
    u.uIntro.value = s.intro
    u.uPx.value = 1.4 * state.gl.getPixelRatio()
    // sink from just above the horizon to mostly gone over PERIOD s; fade out, rise unseen, fade back in
    const p = (s.time % PERIOD) / PERIOD
    const ease = p * p * (3 - 2 * p)
    u.uSink.value = SUN_R * (-0.35 + 1.15 * ease)
    u.uFade.value = Math.min(1, p / 0.12) * Math.min(1, (1 - p) / 0.12)
  })

  return <points geometry={geo} material={mat} frustumCulled={false} />
}
