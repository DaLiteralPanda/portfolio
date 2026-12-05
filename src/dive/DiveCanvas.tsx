import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import AdaptiveDpr from '../lib/AdaptiveDpr'
import { devExpose } from '../lib/devExpose'
import { buildScene } from './build'
import { CAM_TOP, DEPTH, ENTRY_Y, FLOOR, camPitch, camY, dive } from './state'

const VERT = /* glsl */ `
uniform float uEnd, uHalfW, uTime, uSize, uDepth, uFloor, uCross, uTextMask, uShaft, uLit;
uniform vec3 uCam;
uniform vec4 uSlot;
attribute vec4 aG;
attribute float aSlot;
uniform vec4 uShock[4];
attribute float aKind, aBright, aRand;
attribute vec3 aEnd;
varying float vA;

float wave(vec2 p, float t) {
  return 0.22 * sin(p.x * 0.33 + t * 0.9) + 0.14 * sin(p.y * 0.5 - t * 0.7 + p.x * 0.2) + 0.07 * sin((p.x + p.y) * 0.9 + t * 1.6);
}
vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
// the diver drifts down and across in a slow loop; its bubbles start from the same point
vec3 diverAt(vec3 A, float t, out float fade) {
  float ph = fract(t * 0.014);
  fade = sin(3.14159 * ph);
  return A + vec3(2.0 - 4.0 * ph, 0.6 - 1.2 * ph, 0.0);
}
vec3 wrap(vec3 p, vec3 c, vec3 box) { return c + mod(p - c + box * 0.5, box) - box * 0.5; }

void main() {
  vec3 p = position;
  float b = aBright;
  float t = uTime;
  int k = int(aKind + 0.5);
  vec3 box = vec3(36.0, 30.0, 40.0);
  vec3 c = uCam + vec3(0.0, 0.0, -16.0);

  if (k == 0) {
    float h = wave(p.xz, t);
    float e = 0.2;
    float gx = (wave(p.xz + vec2(e, 0.0), t) - h) / e;
    float gz = (wave(p.xz + vec2(0.0, e), t) - h) / e;
    p.y += h;
    float sl = length(vec2(gx, gz));
    b *= 0.4 + 4.0 * pow(sl * 7.0, 3.0); // caustic crests bright, troughs dim
    b *= 1.0 - smoothstep(10.0, 22.0, length(p.xz - uCam.xz)); // fade toward the edges
    vec3 d = normalize(p - uCam);
    b *= mix(0.7, 1.6, smoothstep(0.3, 0.8, d.y)); // brighter inside the window overhead
  } else if (k == 1) {
    float s = aEnd.x;
    p.x += sin(t * 0.25 + aEnd.y) * 0.6 * s;
    b *= uShaft * pow(1.0 - s, 2.2) * (0.65 + 0.35 * sin(t * 0.5 + aEnd.y * 3.0 + s * 3.0));
  } else if (k == 2) {
    p += vec3(sin(t * 0.11 + aRand * 6.3) * 0.6, t * 0.06, cos(t * 0.09 + aRand * 9.0) * 0.6);
    p = wrap(p, c, box);
    b *= step(p.y, -0.1);
  } else if (k == 3) {
    p = vec3(aEnd.x + position.x * 0.12 + sin(t * 2.3 + aRand * 30.0) * 0.07,
             position.y + t * aEnd.z * (0.95 + aRand * 0.1),
             aEnd.y + position.z * 0.12);
    p.y = c.y + mod(p.y - c.y + 15.0, 30.0) - 15.0;
    b *= 1.0 - smoothstep(10.0, 15.0, abs(p.y - c.y));
    b *= step(p.y, -0.1) * step(uFloor, p.y);
    b *= 1.0 - smoothstep(5.0, 11.0, p.y - uFloor); // bubbles only rise just above the seabed rocks
  } else if (k >= 7) {
    // sea life: anchors sit at a depth slot (first project, second project, seabed)
    float sy = aSlot < 0.5 ? uSlot.x : (aSlot < 1.5 ? uSlot.y : (aSlot < 2.5 ? uSlot.z : uSlot.w));
    vec3 A = vec3(aG.x, sy + aG.y, aG.z);
    float sd = aG.w;
    vec3 L = position;
    if (k == 7) {
      bool swirl = sd >= 10.0;
      float s = swirl ? sd - 10.0 : sd;
      // schools cruise along their heading and wrap around the visible frame
      float dir = mod(floor(s * 7.0), 2.0) < 1.0 ? 1.0 : -1.0;
      float spd = 0.9 + fract(s * 3.17) * 0.6;
      float W = 2.0 * uHalfW * max(-A.z, 4.0) + 10.0; // frame width at the school's depth, plus room to leave fully
      float cx = mod(A.x + dir * spd * t + W * 0.5, W) - W * 0.5;
      vec3 cpos = vec3(cx, A.y + sin(t * 0.3 + s * 2.0) * 0.5, A.z + sin(t * 0.2 + s) * 0.8);
      float head = dir > 0.0 ? 0.0 : 3.14159;
      vec3 o = aEnd;
      float fs = o.x * 3.1 + o.y * 5.3 + o.z * 2.7; // per-fish phase
      if (swirl) {
        // ring in the screen plane so every fish shows its side
        float a = t * 0.35 + atan(o.y / 0.6, o.x);
        float rr = length(vec2(o.x, o.y / 0.6)) * (1.0 + 0.08 * sin(t * 0.9 + fs));
        o = vec3(cos(a) * rr, sin(a) * rr * 0.6, o.z);
        head = a + 1.5708; // tangent, swimming counter-clockwise
        cpos = A + vec3(sin(t * 0.15) * 1.5, sin(t * 0.3) * 0.4, 0.0);
      } else {
        // each fish surges and sways a little on its own inside the school
        o += vec3(sin(t * (0.8 + fract(fs) * 0.6) + fs) * 0.35, sin(t * 1.1 + fs * 1.7) * 0.18, sin(t * 0.7 + fs) * 0.2);
      }
      float ph = t * (7.0 + fract(fs) * 2.0) + fs * 6.0;
      float wag = sin(ph - L.x * 5.0) * max(0.0, -L.x - 0.15); // tail beats hardest
      L.z += wag * 0.3 + sin(ph - L.x * 3.0) * 0.03; // whole body flexes a little
      L.y += wag * 0.1;
      if (swirl) L.xy = rot(L.xy, head); else L.xz = rot(L.xz, -head);
      p = cpos + o + L;
    } else if (k == 8 || k == 9) {
      float fade;
      vec3 D = diverAt(A, t, fade);
      if (k == 8) {
        float kick = smoothstep(-0.05, -1.35, L.x);
        L.y += sin(t * 2.2 + (L.z > 0.0 ? 0.0 : 3.14159) + L.x * 1.5) * 0.2 * kick * kick; // legs and fins kick alternately
        L.yz = rot(L.yz, 0.5); // three-quarter view from slightly above
        L.xz = rot(L.xz, 0.3);
        L.x = -L.x; L.z = -L.z; // swims toward -x, along its drift
        p = D + L * 2.1;
      } else {
        float f = fract(t * 0.25 + aEnd.x);
        float wob = sin(t * (2.5 + aEnd.y * 2.0) + aEnd.x * 30.0) * 0.12 * f;
        p = D + vec3(-0.93 * 2.1, 0.2, 0.0) + vec3(L.x * (1.0 + 3.0 * f) + wob, f * 5.5, L.z + wob * 0.5);
        b *= (1.0 - f * f) * 0.9;
      }
      b *= fade;
    } else if (k == 10) {
      float dir = 1.0;
      float ph = fract(t * aEnd.x + 0.3 + sd * 0.13);
      L.y += sin(t * 1.4 - abs(L.z) * 1.6) * 0.22 * abs(L.z);
      L.x *= dir;
      L.xz = rot(L.xz, 0.9); // swimming at an angle across the view, so both wings show
      L.yz = rot(L.yz, -0.55);
      p = A + vec3(aEnd.z + 15.0 * ph, sin(t * 0.2 + sd) * 0.6, 0.0) + L * aEnd.y;
      b *= sin(3.14159 * ph);
    } else if (k == 11) {
      float h = max(0.0, p.y - aEnd.x);
      p.x += sin(t * 0.55 + aEnd.y + h * 0.5) * aEnd.z * 0.06 * h * h;
      p.z += cos(t * 0.45 + aEnd.y * 1.7 + h * 0.4) * aEnd.z * 0.04 * h * h;
    } else if (k == 13) {
      // cruisers (sharks, swordfish): cross the view along x, body sweeping side to side from the tail
      float dir = aEnd.y < 0.0 ? -1.0 : 1.0;
      float ph = fract(t * aEnd.x + sd);
      L.z += sin(t * 2.2 + sd * 5.0 - L.x * 0.9) * 0.07 * aEnd.z * max(0.0, 0.6 - L.x);
      L.y += sin(t * 0.7 + sd) * 0.03 * L.x;
      if (dir < 0.0) L.xz = -L.xz;
      p = A + vec3(dir * (ph - 0.5) * abs(aEnd.y), sin(t * 0.17 + sd * 3.0) * 0.5, 0.0) + L;
      b *= smoothstep(0.0, 0.12, ph) * smoothstep(1.0, 0.88, ph);
    } else if (k == 12) {
      float pulse = sin(t * 1.6 + sd * 5.0);
      float ph = fract(t * 0.015 + sd);
      if (L.y >= 0.0) L.xz *= 1.0 + 0.18 * pulse; else L.xz += sin(t * 1.2 + aEnd.x * 4.0) * 0.08 * aEnd.x;
      p = A + vec3(0.0, ph * 8.0 - 4.0, 0.0) + L;
      b *= sin(3.14159 * ph);
    }
    // appear as the camera reaches their depth; corals stay with the seabed
    if (k == 7 || k == 8 || k == 9) b *= 2.6; // small crisp dots, so each one is brighter
    if (k != 11) b *= 3.2 * (1.0 - smoothstep(6.0, 9.5, abs(p.y - uCam.y)));
  }

  if (k == 2) {
    vec3 q = abs(p - c) / (box * 0.5);
    b *= 1.0 - smoothstep(0.8, 1.0, max(q.x, max(q.y, q.z)));
  }

  // click shocks: an expanding shell that pushes dots out and lights them
  for (int i = 0; i < 4; i++) {
    vec4 s = uShock[i];
    float age = t - s.w;
    if (age > 0.0 && age < 4.0) {
      vec3 dv = p - s.xyz;
      float d = length(dv);
      float r = age * 5.0;
      float f = exp(-(d - r) * (d - r) / 1.2) * exp(-age * 1.0);
      p += dv / (d + 1e-3) * f * 1.3;
      b *= 1.0 + f * 1.6;
    }
  }

  // surface crossing: a short wobble/refraction on everything as the camera passes through the sheet
  if (uCross > 0.001) {
    p += vec3(sin(p.y * 2.7 + t * 6.0), sin(p.x * 1.9 + t * 5.0) * 0.6, cos(p.z * 2.3 + t * 4.3)) * 0.18 * uCross;
  }
  float dist = length(p - uCam);
  b *= exp(-dist * (k == 0 ? 0.025 : 0.04));
  if (k < 3) b *= mix(1.0, 0.45, clamp(-p.y / uDepth, 0.0, 1.0)); // darker with depth
  if (k == 0) b *= 1.0 + 3.5 * uLit; // lit water near the surface: bright underside, thick particulate
  if (k == 2) b *= (1.0 + 1.4 * uLit) * (1.0 - 0.6 * uEnd) * step(fract(aRand * 7.31), 1.0 - 0.45 * uEnd); // thinned on the seabed screen // lit, but quiet enough for the fish silhouettes to stand out
  if (k == 4) b *= mix(2.1, 1.35, uEnd) * exp(dist * 0.025) * step(fract(aRand * 13.7), 1.0 - 0.3 * uEnd); // a faint floor at the end, not snow // the seabed keeps its own, flatter falloff
  if (k == 11) b *= 0.6 * exp(dist * 0.02); // kept well below blow-out
  if (k >= 7 && k != 11) b *= exp(dist * 0.03); // creatures keep their brightness at mid-distance

  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.xy *= 1.0 + 0.06 * uCross * sin(t * 3.0 + gl_Position.y * 2.0);
  float z = -mv.z;
  float sz = (k == 7 || k == 8 || k == 9) ? (aBright > 0.6 ? 1.15 : 0.7) + aRand * 0.2 : k >= 7 ? 1.3 + aRand * 0.6 : k == 3 ? 1.7 : (k == 0 ? (0.35 + aRand * 0.4) * (1.0 + 0.9 * uLit) : 0.6 + aRand * 0.8);
  gl_PointSize = clamp(uSize * sz / z, k == 3 ? 1.6 : 1.0, uSize * 0.12);
  vA = clamp(b, 0.0, 1.0) * smoothstep(0.2, 1.2, z);
  // shafts dim behind the text column (left side on wide screens)
  if (k == 11 || k == 4 || k == 2) vA *= 1.0 - 0.8 * uEnd * (1.0 - smoothstep(-0.1, 0.25, gl_Position.x / gl_Position.w)); // clear behind skills text
  if (k >= 7 && k != 11) vA *= 1.0 - (k == 7 && aG.w >= 10.0 ? 0.35 : 0.75) * uTextMask * (1.0 - smoothstep(-0.25, 0.1, gl_Position.x / gl_Position.w));
  if (k == 1) vA *= 1.0 - 0.7 * uTextMask * (1.0 - smoothstep(-0.2, 0.05, gl_Position.x / gl_Position.w));
}
`
const FRAG = /* glsl */ `
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(vec3(1.0), smoothstep(0.5, 0.15, d) * vA);
}
`

const FOV = 50

function Scene({ narrow }: { narrow: boolean }) {
  const { camera, size, gl } = useThree()
  const shockI = useRef(0)

  const { geo, mat } = useMemo(() => {
    const P = buildScene(narrow)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.pos, 3))
    g.setAttribute('aEnd', new THREE.Float32BufferAttribute(P.end, 3))
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(P.kind, 1))
    g.setAttribute('aBright', new THREE.Float32BufferAttribute(P.bright, 1))
    g.setAttribute('aRand', new THREE.Float32BufferAttribute(P.rand, 1))
    g.setAttribute('aG', new THREE.Float32BufferAttribute(P.g, 4))
    g.setAttribute('aSlot', new THREE.Float32BufferAttribute(P.slot, 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -30, 0), 1e4)
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSize: { value: 30 },
        uDepth: { value: DEPTH },
        uFloor: { value: FLOOR },
        uCross: { value: 0 },
        uTextMask: { value: narrow ? 0 : 1 },
        uCam: { value: new THREE.Vector3() },
        uSlot: { value: new THREE.Vector4(-8, -25, -40, FLOOR) },
        uShaft: { value: 1 },
        uLit: { value: 1 },
        uHalfW: { value: 0.83 },
        uEnd: { value: 0 },
        uShock: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, -100)) },
      },
    })
    return { geo: g, mat: m }
  }, [narrow])

  useEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  useEffect(() => devExpose('dive', { geo, mat, camera }), [geo, mat, camera])

  // Press anywhere on the water (not on text or links) to send a shock shell through the dots.
  useEffect(() => {
    const ray = new THREE.Raycaster()
    const down = (e: PointerEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('a, button, .dive__box')) return
      const r = gl.domElement.getBoundingClientRect()
      if (e.clientY < r.top || e.clientY > r.bottom) return
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      const at = ray.ray.at(10, new THREE.Vector3())
      const s = mat.uniforms.uShock.value[shockI.current++ % 4] as THREE.Vector4
      s.set(at.x, at.y, at.z, mat.uniforms.uTime.value)
    }
    window.addEventListener('pointerdown', down)
    return () => window.removeEventListener('pointerdown', down)
  }, [camera, gl, mat])

  useFrame((state, dt) => {
    const u = mat.uniforms
    u.uTime.value += Math.min(dt, 0.1)
    u.uSize.value = 26 * state.viewport.dpr * (size.height / 900)
    const p = dive.progress
    const pre = dive.pre
    // crossfade window: start just under the hero's waterline, then follow the scroll depth
    const y = THREE.MathUtils.lerp(ENTRY_Y, camY(p), pre * pre * (3 - 2 * pre))
    const cam = camera as THREE.PerspectiveCamera
    const aspect = size.width / size.height
    const fov = FOV * (aspect < 1 ? 1.25 : 1)
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix() }
    u.uHalfW.value = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect
    cam.position.set(0, y, 0)
    cam.rotation.set(camPitch(p), 0, 0)
    // just under the sheet: a short wobble/refraction that settles as the camera sinks
    u.uCross.value = Math.exp(-((y - ENTRY_Y) ** 2) / 0.35) * (1 - pre)
    u.uCam.value.copy(cam.position)

    // light shafts: gone by the time the second project is in place
    const [p1, p2, p3] = dive.panelP
    u.uShaft.value = 1 - THREE.MathUtils.smoothstep(p, p1 * 0.6, p1 + (p2 - p1) * 0.6)
    u.uLit.value = 1 - THREE.MathUtils.smoothstep(p, p1, p2)
    u.uEnd.value = THREE.MathUtils.smoothstep(p, p3 + (1 - p3) * 0.3, 1)
    // creatures live at the depth where each project is in view
    u.uSlot.value.set(camY(p1), camY(p2), camY(p3), FLOOR)
  })

  return <points geometry={geo} material={mat} frustumCulled={false} />
}

/**
 * The loop only runs once the dive is near the screen, so without this its first frame (shader
 * compile + uploading every dot) would land in the middle of the beach handoff as a visible freeze.
 * Compile and draw one frame while the stage is still invisible, once the page is idle.
 */
function Warmup() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    let done = false
    const run = () => {
      if (done) return
      done = true
      gl.compile(scene, camera)
      gl.render(scene, camera)
    }
    const idle = 'requestIdleCallback' in window // not in every Safari
    const id = idle ? window.requestIdleCallback(run, { timeout: 4000 }) : window.setTimeout(run, 1500)
    return () => {
      done = true
      if (idle) window.cancelIdleCallback(id)
      else clearTimeout(id)
    }
  }, [gl, scene, camera])
  return null
}

export default function DiveCanvas({ visible, narrow }: { visible: boolean; narrow: boolean }) {
  return (
    <Canvas
      dpr={[0.75, 2]}
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
      camera={{ fov: FOV, near: 0.1, far: 200, position: [0, CAM_TOP, 0] }}
      frameloop={visible ? 'always' : 'never'}
      onCreated={({ gl }) => gl.setClearColor('#000000')}
    >
      <AdaptiveDpr />
      <Scene narrow={narrow} />
      <Warmup />
    </Canvas>
  )
}
