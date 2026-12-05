import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { devExpose } from '../lib/devExpose'
import { SNOISE } from '../lib/glsl'
import { FullscreenPass, PingPong, shader } from '../lib/fs'
import { heroScroll, pointer } from '../lib/pointer'
import { SHADOW, shoreJS } from './beach'
import { SUN } from './sky'
import { TRAIL_N, bottleTrail, heroClock } from './bottle'

/**
 * A dot-cloud ocean and beach. Three point sets share one shader:
 *   sea  – Gerstner swells rolling toward a curved shoreline, shoaling and steepening in the shallows
 *   sand – a finer, dimmer, gently sloped beach; swash runs up it and leaves a brighter wet band that fades
 *   foam – a dense band in the surf zone, lit only where waves break and at the swash front
 * A damped wave-equation sim rides on top of the swells for touch: a press pushes a dent into the water,
 * holding deepens it, releasing lets it rebound with a ring, dragging while held carves a wake.
 * Clicking the sand leaves a small footprint that fades. No hover interaction.
 */

// world layout
const X0 = -16
const X1 = 44 // far enough that open water runs out under the sky object
const Z0 = -30
const Z1 = 12
// wave-sim window over the foreground water
const SIM_C = new THREE.Vector2(3, -1)
const SIM_W = 20
const SIM_D = 14
const SIM_H = 0.5
const FEET = 8

const SHORE_GLSL = /* glsl */ `
float shore(float x){ return 2.0 + 1.8 * sin(x * 0.11 + 0.6) + 0.9 * sin(x * 0.27 + 1.3) + x * 0.08; }
`

/* ---------- touch sim (r = h now, g = h previous) ---------- */
const simFrag = /* glsl */ `
precision highp float;
uniform sampler2D uPrev;
uniform vec2 uTexel;
uniform vec2 uA;
uniform vec2 uB;
uniform float uWake;
uniform vec2 uClick;
uniform float uClickAmp;
varying vec2 vUv;
float segDist(vec2 p, vec2 a, vec2 b){
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}
void main(){
  vec4 s = texture2D(uPrev, vUv);
  float h = s.r, p = s.g;
  float n = texture2D(uPrev, vUv + vec2(0.0, uTexel.y)).r;
  float so = texture2D(uPrev, vUv - vec2(0.0, uTexel.y)).r;
  float e = texture2D(uPrev, vUv + vec2(uTexel.x, 0.0)).r;
  float w = texture2D(uPrev, vUv - vec2(uTexel.x, 0.0)).r;
  float nh = 2.0 * h - p + (n + so + e + w - 4.0 * h) * 0.3;
  nh *= 0.989;
  vec2 wp = (vUv - 0.5) * vec2(${SIM_W.toFixed(1)}, ${SIM_D.toFixed(1)}) + vec2(${SIM_C.x.toFixed(1)}, ${SIM_C.y.toFixed(1)});
  float d = segDist(wp, uA, uB);
  vec2 dc = wp - uClick;
  // displacement sources (into both channels) so pulses ring outward; negative = pushed down
  float src = -uWake * exp(-d * d / 0.22) - uClickAmp * exp(-dot(dc, dc) / 0.45);
  nh += src;
  float ph = h + src;
  vec2 b = min(vUv, 1.0 - vUv);
  float absorb = mix(0.9, 1.0, smoothstep(0.0, 0.08, min(b.x, b.y)));
  gl_FragColor = vec4(clamp(nh * absorb, -6.0, 6.0), clamp(ph * absorb, -6.0, 6.0), 0.0, 1.0);
}
`

const vert = /* glsl */ `
#define PI 3.14159265
uniform float uTime;
uniform float uSize;
uniform float uIntro;
uniform sampler2D uSim;
uniform vec2 uHoldPos;
uniform float uHold;
uniform vec2 uFlashPos;
uniform float uFlashT;
uniform vec4 uFeet[${FEET}];
uniform vec4 uShadow;
uniform vec4 uTrail[${TRAIL_N}]; // the bottle's groove: (x, z, time laid, depth)
uniform float uTrailW;
uniform vec2 uSunNdc;
uniform vec3 uSunDir;
uniform vec3 uSunGlit;   // where the sunlight comes from, for the reflection
uniform vec3 uGlitEye;   // eye the reflection path is aimed at
uniform float uAspect;
attribute float aRand;
attribute float aKind;
attribute vec3 aScatter;
varying float vAlpha;
${SNOISE}
${SHORE_GLSL}

void gw(vec2 p, float t, vec2 dir, float L, float A, float q, float amp, inout vec3 acc, out float th){
  float k = 2.0 * PI / L;
  float w = sqrt(9.8 * k) * 0.55;
  th = k * dot(dir, p) - w * t;
  acc.xz += (q / (k * 4.0)) * amp * dir * cos(th); // Gerstner: points bunch at crests
  acc.y += A * amp * sin(th);
}
vec3 swell(vec2 p, float t, float amp, float q, out float th1){
  vec3 acc = vec3(0.0);
  float th;
  gw(p, t, normalize(vec2(0.15, 1.0)), 7.0, 0.15, q, amp, acc, th1);
  gw(p, t, normalize(vec2(-0.3, 1.0)), 4.4, 0.08, q, amp, acc, th);
  gw(p, t, normalize(vec2(0.45, 1.0)), 2.7, 0.04, q, amp, acc, th);
  gw(p, t, normalize(vec2(0.05, 1.0)), 12.0, 0.1, q, amp, acc, th);
  return acc;
}
float sandH(vec2 p, float d){
  return d * 0.11 + 0.05 * snoise(vec3(p * 0.55, 3.1)) + 0.015 * snoise(vec3(p * 2.3, 1.7));
}
float simAt(vec2 p){
  vec2 u = (p - vec2(${SIM_C.x.toFixed(1)}, ${SIM_C.y.toFixed(1)})) / vec2(${SIM_W.toFixed(1)}, ${SIM_D.toFixed(1)}) + 0.5;
  float inside = step(0.0, u.x) * step(u.x, 1.0) * step(0.0, u.y) * step(u.y, 1.0);
  return texture2D(uSim, u).r * ${SIM_H.toFixed(2)} * inside;
}

// ---- per-wave swash (keep identical to bottle.ts: swashPhaseW / waveHash / waveAmp / runupAtX) ----
// a low-amplification hash, so GPU floats and JS doubles agree
float waveHash(float n, float s){
  n = n - 1000.0 * floor(n / 1000.0);
  return fract(fract(n * 0.6180339887 + s) * fract(n * 0.7548776662 + s * 1.7) * 13.71 + s * 0.31);
}
// sets: in some groups of 7 waves, 3 big ones in a row then a calm stretch; elsewhere a random mix
float waveAmpN(float n){
  float g = floor(n / 7.0);
  float k = n - 7.0 * g;
  if (waveHash(g, 0.37) < 0.45) return k < 3.0 ? 1.15 + 0.25 * waveHash(n, 0.11) : 0.5 + 0.25 * waveHash(n, 0.23);
  return 0.7 + 0.45 * waveHash(n, 0.53);
}
// wave n's peak reach at shore position x: its size, lean and front wobble
float waveReach(float n, float x){
  float lean = (waveHash(n, 0.71) - 0.5) * 2.0;
  float shape = 1.0 + 0.18 * lean * sin(x * 0.06) + 0.06 * sin(x * 0.9 + n * 2.3) + 0.04 * sin(x * 2.1 + n * 1.1);
  return 1.5 * waveAmpN(n) * shape;
}
// run-up above the shoreline at shore position x (shore z = sh) and time t; also the warped phase and the
// wave's overall size. Arrival times jitter (a smooth monotonic phase warp), each wave's height, lean and
// front wobble come from its number; the number changes where the run-up is zero, so nothing pops.
float swashAt(float x, float sh, float t, out float psiW, out float amp){
  float k1 = 2.0 * PI / 7.0;
  float w1 = sqrt(9.8 * k1) * 0.55;
  float psi0 = k1 * dot(normalize(vec2(0.15, 1.0)), vec2(x, sh)) - w1 * t - 0.6;
  psiW = psi0 - 0.55 * sin(0.41 * psi0 + 1.3);
  float n = floor((psiW + PI * 0.5) / (2.0 * PI));
  amp = waveReach(n, x) / 1.5; // this wave's peak reach here, as a fraction of the base run-up
  return 1.5 * amp * pow(0.5 + 0.5 * sin(psiW), 1.6);
}

void main(){
  vec2 xz = position.xz;
  float t = uTime;
  float sh = shore(xz.x);
  float d = xz.y - sh;      // > 0 on land
  float ds = -d;            // distance out to sea

  // swash: water runs up the slope in step with the main swell; every wave its own (swashAt, mirrored in
  // bottle.ts so the bottle feels exactly this water)
  float k1 = 2.0 * PI / 7.0;
  float w1 = sqrt(9.8 * k1) * 0.55;
  float R = 1.5;
  float psi, waveAmp;
  float runup = swashAt(xz.x, sh, t, psi, waveAmp);
  float Rw = R * waveAmp; // this wave's reach
  float water = 1.0 - smoothstep(runup - 0.25, runup, d);

  // swells: grow and steepen in the shallows, die into the swash
  float amp = (1.0 + 0.6 * smoothstep(7.0, 2.2, ds)) * smoothstep(-0.3, 1.6, ds);
  float q = mix(0.75, 1.0, smoothstep(6.0, 2.0, ds));
  float th1;
  vec3 sw = swell(xz, t, amp, q, th1);
  float sim = simAt(xz) * water;
  float sand = sandH(xz, d);

  // press: a dent under the cursor (deepens while held); click flare
  vec2 dh = xz - uHoldPos;
  float gh = exp(-dot(dh, dh) / 0.9) * uHold * water;
  vec2 df = xz - uFlashPos;
  float fl = exp(-dot(df, df) / 0.6) * exp(-uFlashT * 3.0);
  float waterY = sw.y + sim - gh * 0.6;
  waterY = max(waterY, sand + 0.015);

  // lighting from the water surface
  float e = 0.12;
  float thx, thz;
  float hx = swell(xz + vec2(e, 0.0), t, amp, q, thx).y + simAt(xz + vec2(e, 0.0)) * water;
  float hz = swell(xz + vec2(0.0, e), t, amp, q, thz).y + simAt(xz + vec2(0.0, e)) * water;
  float h0 = sw.y + sim;
  vec3 n = normalize(vec3(-(hx - h0) / e, 1.0, -(hz - h0) / e));
  vec3 L = normalize(vec3(-0.45, 0.6, 0.65));
  float lit = pow(max(dot(n, L), 0.0), 6.0) * 1.6;
  float rim = pow(1.0 - abs(n.y), 1.5) * 0.6;
  float crest = smoothstep(0.06, 0.3, sw.y) * 0.55 + clamp(abs(sim) * 2.5, 0.0, 1.2);

  // breaking: just behind each crest in the surf zone, then dissipating
  float breakZone = smoothstep(5.2, 3.2, ds) * smoothstep(0.1, 1.0, ds);
  float since = mod(PI * 0.5 - th1, 2.0 * PI) / (2.0 * PI);
  float foam = exp(-since * 5.0) * breakZone * smoothstep(0.0, 0.3, sw.y + 0.2);
  float front = exp(-pow((d - runup) / 0.14, 2.0)) * step(-1.2, d);

  // wet sand: time since the swash last covered this spot
  float c = 2.0 * pow(clamp(d / max(Rw, 1e-3), 0.0, 1.0), 1.0 / 1.6) - 1.0;
  float a = asin(clamp(c, -1.0, 1.0));
  float covered = step(c, sin(psi)) * step(0.0, d) * step(d, Rw);
  float tsince = mod(a - psi, 2.0 * PI) / w1;
  // wet glow only where water actually got: this wave's reach, or (fading on from where it left off) the
  // previous wave's if it went further. Beyond both, the sand stays dry (no phantom glow every wave).
  float nW = floor((psi + PI * 0.5) / (2.0 * PI));
  float Rprev = waveReach(nW + 1.0, xz.x);
  float sinceStart = (1.0 - fract((psi + PI * 0.5) / (2.0 * PI))) * (2.0 * PI) / w1; // since this wave began
  // (this wave's glow only once it has run up past here and is draining; until then, the previous wave's)
  float falling = step(0.0, cos(psi));
  // a real wet patch: its top edge is soft and ragged (lobes and cusps along the shore, a per-dot dither),
  // the sand just above the retreating water is the dampest, and it dries from the top down, in patches
  float lobes = 0.11 * sin(xz.x * 1.25 + nW * 1.7) + 0.07 * sin(xz.x * 2.9 + nW * 0.9) - 0.05 * abs(sin(xz.x * 2.2 + nW * 2.6));
  float dither = (aRand - 0.5) * 0.18;
  float edgeHere = 1.0 - smoothstep(Rw + lobes - 0.28, Rw + lobes + 0.02, d + dither);
  float edgePrev = 1.0 - smoothstep(Rprev + lobes - 0.28, Rprev + lobes + 0.02, d + dither);
  float holdWet = 0.65 + 0.5 * snoise(vec3(xz * 1.4, nW * 0.37));       // some spots hold water longer
  float topness = smoothstep(0.25, 1.0, d / max(Rw, 1e-3));         // thin film near the top dries first
  float tau = mix(1.5, 0.55, topness) * holdWet;
  float wetHere = falling * (1.0 - covered) * edgeHere * exp(-tsince / max(tau, 0.2)) * (1.0 - 0.45 * topness);
  float wetPrev = (1.0 - covered) * max(1.0 - falling, 1.0 - edgeHere) * edgePrev
                * 0.5 * exp(-(sinceStart + 0.25 * 2.0 * PI / w1) / max(tau, 0.2));
  float wet = step(0.0, d) * max(wetHere, wetPrev);

  // footprints on the sand
  float foot = 0.0;
  for (int i = 0; i < ${FEET}; i++){
    vec4 f = uFeet[i];
    vec2 r = xz - f.xy;
    float age = t - f.z;
    foot += f.w * exp(-dot(r, r) / 0.03) * exp(-max(age, 0.0) / 5.0) * step(0.0, age);
  }

  vec3 target;
  float alpha;
  float sizeK;
  if (aKind < 0.5){
    // sea
    target = vec3(xz.x + sw.x, waterY, xz.y + sw.z);
    float sunFace = pow(max(dot(n, uSunDir), 0.0), 3.0) * smoothstep(0.0, 0.2, sw.y);
    alpha = (0.08 + lit * 0.85 + rim * 0.8 + crest * 1.15 + sunFace * 0.35 + fl * 0.5 + gh * 0.4) * water;
    sizeK = 1.0;
  } else if (aKind < 1.5){
    // sand
    // the bottle's track: the sand thins and darkens in its channel (the bright ridges are their own dots,
    // BottleTrack in BeachProps); fades over ~8 s, gone once the swash runs over it
    float groove = 0.0;
    if (d > -0.1){
      for (int i = 0; i < ${TRAIL_N}; i++){
        vec4 tp = uTrail[i];
        float age = t - tp.z;
        if (tp.z < 0.0 || age < 0.0 || age > 10.0) continue;
        float r = length(xz - tp.xy);
        float hw = tp.w; // half-width: narrow slide groove, or a broad rolled impression
        if (r > hw * 1.2) continue;
        float inside = 1.0 - smoothstep(hw * 0.7, hw * 1.0, r);
        float depthK = hw > uTrailW * 1.5 ? 0.5 : 1.0; // a roll presses shallower
        groove = max(groove, inside * depthK * (1.0 - smoothstep(8.0, 10.0, age)));
      }
    }
    target = vec3(xz.x, sand - foot * 0.07 - groove * 0.02, xz.y);
    float litS = max(dot(normalize(vec3(-(sandH(xz + vec2(e, 0.0), d + e * 0.0) - sand) / e, 1.0, 0.11)), L), 0.0);
    alpha = (0.11 + 0.16 * litS + wet * 0.27 + foot * 0.2) * (1.0 - 0.65 * covered) * smoothstep(-0.4, 0.2, d);
    // the umbrella's shadow: sand dots thin out and dim in a soft ellipse
    float shade = 1.0 - smoothstep(0.5, 1.0, length((xz - uShadow.xy) / uShadow.zw));
    alpha *= (1.0 - 0.6 * shade) * step(shade * 0.45, aRand);
    // fewer, darker sand dots in the track's channel
    alpha *= (1.0 - 0.95 * groove) * step(groove * 0.85, aRand); // (also on the brighter wet sand)
    sizeK = 0.62;
  } else {
    // foam
    target = vec3(xz.x + sw.x * 0.6, waterY + aRand * 0.05, xz.y + sw.z * 0.6);
    alpha = (foam * 1.3 + front * 0.9 * step(d, runup + 0.2)) * (0.5 + 0.5 * aRand);
    sizeK = 0.8;
  }

  // load-in: each dot starts loosely above its spot and rains down into place
  float k = clamp((uIntro - aRand * 0.35) / 0.65, 0.0, 1.0);
  k = 1.0 - pow(1.0 - k, 3.0);
  vec3 pos = mix(aScatter, target, k);
  alpha += (1.0 - k) * 0.5 * step(aKind, 1.5);

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z;
  vec2 ndc = gl_Position.xy / gl_Position.w;

  // sunset glitter: a real specular reflection. A dot glints when its swell normal is the half-vector
  // between the sun and the eye, so the path runs from the horizon under the sun toward the eye, narrow
  // far off and widening near, breaking up over the swells. Twinkle + short dashes ride on top.
  float glitter = 0.0;
  if (aKind != 1.0){
    vec3 P = vec3(xz.x + sw.x, waterY, xz.y + sw.z);
    vec3 V = normalize(uGlitEye - P);
    vec3 S = normalize(uSunGlit - P);
    vec3 H = normalize(V + S);
    float spec = pow(max(dot(n, H), 0.0), mix(9.0, 34.0, smoothstep(6.0, 34.0, dist)));  // looser near the camera, so the path widens toward the viewer
    float tw = step(0.62, fract(sin(aRand * 917.0 + floor(t * 12.0 + aRand * 11.0)) * 437.5));
    float row = floor(ndc.y * 160.0 + sw.y * 6.0);
    float hr = fract(sin(row * 12.9898) * 43758.5453);
    float dashP = fract(ndc.x * uAspect * (18.0 + 30.0 * hr) + hr * 7.0 + t * (0.15 + 0.2 * hr) + th1 * 0.08);
    float dash = smoothstep(0.0, 0.08, dashP) * (1.0 - smoothstep(0.35, 0.45, dashP));
    float shoreFade = smoothstep(2.0, 3.6, ds);                     // gone well before the swash line
    glitter = spec * (0.6 + 2.6 * dash + 2.2 * tw) * water * shoreFade * k * k;  // glints only once the dots have landed
  }
  float fog = smoothstep(46.0, 9.0, dist) * smoothstep(1.2, 4.5, dist);
  float edge = smoothstep(${X0.toFixed(1)}, ${(X0 + 4).toFixed(1)}, xz.x) * smoothstep(${X1.toFixed(1)}, ${(X1 - 4).toFixed(1)}, xz.x)
             * smoothstep(${Z0.toFixed(1)}, ${(Z0 + 5).toFixed(1)}, xz.y) * smoothstep(${Z1.toFixed(1)}, ${(Z1 - 3).toFixed(1)}, xz.y);
  vAlpha = alpha * fog * edge + glitter * edge * pow(fog, 0.25);
  gl_PointSize = vAlpha < 0.003 ? 0.0 : clamp(uSize * sizeK * (0.55 + aRand * 0.9) * (1.0 + min(glitter, 1.5) * 0.6) / dist, 1.0, uSize * 0.22);
}
`

const frag = /* glsl */ `
varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(vec3(1.0), smoothstep(0.5, 0.15, d) * vAlpha);
}
`

// cameras: a low, cinematic view along the shoreline; the scroll dive skims the water
/** How far a portrait phone turns right (rad), toward the umbrella. */
const PHONE_YAW = 0.12
const POSE_A = { pos: new THREE.Vector3(-9, 1.9, 3.4), look: new THREE.Vector3(10, -0.45, 0.6) }
const POSE_B = { pos: new THREE.Vector3(-4, 0.6, 0.6), look: new THREE.Vector3(14, 0.1, -1.5) }

/**
 * The eye the sun's reflection is aimed at: over open water at the point seen ~53% across and 56% down
 * the screen (16:9 framing), at camera height. The path then runs diagonally from the sun's base down to
 * the right, clear of the name.
 */
function glitterEye() {
  const cam = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 100)
  cam.position.copy(POSE_A.pos)
  cam.lookAt(POSE_A.look)
  cam.updateMatrixWorld()
  const ray = new THREE.Raycaster()
  ray.setFromCamera(new THREE.Vector2(0.53 * 2 - 1, 1 - 0.56 * 2), cam)
  const hit = new THREE.Vector3()
  ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)
  // a raised eye pulls the mirror point closer, so the band runs from the horizon well into the mid-ground
  return hit.setY(4.5)
}

/** Sample points in a wedge in front of the camera: dense near, sparse far, roughly even on screen. */
function scatterInWedge(count: number, accept: (x: number, z: number) => boolean) {
  const out = new Float32Array(count * 3)
  const cx = POSE_A.pos.x
  const cz = POSE_A.pos.z
  const fwd = Math.atan2(POSE_A.look.z - cz, POSE_A.look.x - cx)
  const rmin = 1.2
  const rmax = 48
  let n = 0
  let guard = 0
  while (n < count && guard++ < count * 40) {
    const r = Math.random() < 0.65 ? rmin * Math.exp(Math.random() * Math.log(rmax / rmin)) : rmax * Math.sqrt(Math.random())
    const a = fwd + (Math.random() - 0.5) * 2.3
    const x = cx + Math.cos(a) * r
    const z = cz + Math.sin(a) * r
    if (x < X0 || x > X1 || z < Z0 || z > Z1 || !accept(x, z)) continue
    out[n * 3] = x
    out[n * 3 + 2] = z
    n++
  }
  return out.subarray(0, n * 3)
}

export default function Ocean({ still = false }: { still?: boolean }) {
  const { gl, size, camera } = useThree()
  const mobile = size.width < 700
  const SIM = mobile ? 128 : 256

  const geo = useMemo(() => {
    const scale = mobile ? 0.33 : 1
    const sets = [
      scatterInWedge(Math.round(170000 * scale), (x, z) => z - shoreJS(x) < 1.8), // sea
      scatterInWedge(Math.round(100000 * scale), (x, z) => z - shoreJS(x) > -0.4), // sand
      scatterInWedge(Math.round(45000 * scale), (x, z) => {
        const d = z - shoreJS(x)
        return d > -5.6 && d < 1.8
      }), // foam
    ]
    const total = sets.reduce((s, a) => s + a.length / 3, 0)
    const pos = new Float32Array(total * 3)
    const kind = new Float32Array(total)
    const rnd = new Float32Array(total)
    const scatter = new Float32Array(total * 3)
    let o = 0
    sets.forEach((set, ki) => {
      for (let i = 0; i < set.length / 3; i++, o++) {
        const x = set[i * 3]
        const z = set[i * 3 + 2]
        pos[o * 3] = x
        pos[o * 3 + 2] = z
        kind[o] = ki
        rnd[o] = Math.random()
        scatter[o * 3] = x + (Math.random() - 0.5) * 1.6
        scatter[o * 3 + 1] = 1.2 + Math.pow(Math.random(), 0.7) * 5
        scatter[o * 3 + 2] = z + (Math.random() - 0.5) * 1.6
      }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1))
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1))
    g.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3))
    return g
  }, [mobile])

  const sim = useMemo(() => {
    const w = SIM
    const h = Math.round((SIM * SIM_D) / SIM_W)
    const pp = new PingPong(w, h, true)
    const mat = shader(simFrag, {
      uPrev: { value: null },
      uTexel: { value: new THREE.Vector2(1 / w, 1 / h) },
      uA: { value: new THREE.Vector2() },
      uB: { value: new THREE.Vector2() },
      uWake: { value: 0 },
      uClick: { value: new THREE.Vector2() },
      uClickAmp: { value: 0 },
    })
    return { pp, mat, pass: new FullscreenPass() }
  }, [SIM])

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
          uSize: { value: 22 * gl.getPixelRatio() },
          uIntro: { value: still ? 1 : 0 },
          uSim: { value: sim.pp.read.texture },
          uHoldPos: { value: new THREE.Vector2(99, 99) },
          uHold: { value: 0 },
          uFlashPos: { value: new THREE.Vector2(99, 99) },
          uFlashT: { value: 99 },
          uFeet: { value: Array.from({ length: FEET }, () => new THREE.Vector4(0, 0, 0, 0)) },
          uShadow: { value: SHADOW.clone() },
          uTrail: { value: bottleTrail.pts },
          uTrailW: bottleTrail.width,
          uSunNdc: { value: new THREE.Vector2(0, 0) },
          uSunDir: { value: SUN.clone().sub(new THREE.Vector3(-9, 0, 3.4)).setY(6).normalize() },
          uSunGlit: { value: SUN.clone().setY(SUN.y + 3.6) },
          uGlitEye: { value: glitterEye() },
          uAspect: { value: 1 },
        },
      }),
    [gl, still, sim],
  )

  useEffect(() => devExpose('ocean', mat), [mat])
  useEffect(
    () => () => {
      geo.dispose()
      mat.dispose()
      sim.pp.dispose()
      sim.mat.dispose()
      sim.pass.dispose()
    },
    [geo, mat, sim],
  )

  // dev-only: read the touch sim back, to check a press pushes down (min < 0) and stays bounded
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __simStats?: () => object }
    w.__simStats = () => {
      const t = sim.pp.read
      const buf = new Uint16Array(t.width * t.height * 4)
      gl.readRenderTargetPixels(t, 0, 0, t.width, t.height, buf)
      let min = Infinity
      let max = -Infinity
      for (let i = 0; i < buf.length; i += 4) {
        const v = THREE.DataUtils.fromHalfFloat(buf[i])
        min = Math.min(min, v)
        max = Math.max(max, v)
      }
      return { min, max }
    }
    return () => {
      delete w.__simStats
    }
  }, [gl, sim])

  useLayoutEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    // keep the 16:9 horizontal framing on narrower screens (they gain a little vertical view instead),
    // so the shoreline composition and the umbrella stay in frame
    const aspect = size.width / Math.max(1, size.height)
    // narrower than 16:9: the name (sized in vw) grows relative to the height, so turn the camera a little
    // left (the shoreline slides right, clear of the name) and widen a touch so the umbrella stays in frame
    // (capped at the 4:3 amount: portrait screens keep the 4:3 composition at the bottom, with more sky above)
    const narrow = Math.min(0.45, Math.max(0, 16 / 9 - aspect))
    const keepH = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(18)) * Math.max(1, 16 / 9 / aspect) * (1 + 0.5 * narrow))
    // phones in portrait: wide enough across (±16.5°) and turned a little right, so the sun, bottle, mat and
    // umbrella all fit side by side; the extra height goes to sky and near water
    const phoneFov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(16.5)) / Math.min(1, aspect))
    cam.fov = mobile ? Math.max(52, THREE.MathUtils.radToDeg(phoneFov)) : THREE.MathUtils.radToDeg(keepH)
    // the 16:9 frame's bottom edge stays put; any extra height on narrower screens is added as sky
    pitchUp.current = mobile ? 0 : (keepH - THREE.MathUtils.degToRad(36)) / 2 + 0.1 * narrow
    yawLeft.current = mobile ? -PHONE_YAW * Math.min(1, Math.max(0, (1 - aspect) / 0.4)) : 0.42 * narrow
    cam.near = 0.1
    cam.far = 80
    cam.position.copy(POSE_A.pos)
    cam.lookAt(POSE_A.look)
    cam.updateProjectionMatrix()
  }, [camera, mobile, size.width, size.height])

  const ray = useMemo(() => new THREE.Raycaster(), [])
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), [])
  const hit = useMemo(() => new THREE.Vector3(), [])
  const ndc = useMemo(() => new THREE.Vector2(), [])
  const look = useMemo(() => new THREE.Vector3(), [])
  const skyV = useMemo(() => new THREE.Vector3(), [])
  const pitchUp = useRef(0)
  const yawLeft = useRef(0)
  const st = useRef({
    time: still ? 14 : 0,
    intro: still ? 1 : 0,
    last: new THREE.Vector2(),
    hasLast: false,
    presses: pointer.presses,
    wasDown: false,
    held: 0,
    onWater: false,
    flashT: 99,
    foot: 0,
  })

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = st.current
    const u = mat.uniforms
    if (!still) {
      s.time += dt
      s.intro = Math.min(1, s.intro + dt / 2.0)
    }
    u.uTime.value = s.time
    heroClock.t = s.time
    u.uIntro.value = s.intro
    u.uSize.value = 22 * state.gl.getPixelRatio()

    // scroll: the camera dives low and skims along the water
    const pr = still ? 0 : heroScroll.progress
    const e = pr * pr * (3 - 2 * pr)
    const cam = state.camera
    cam.position.lerpVectors(POSE_A.pos, POSE_B.pos, e)
    const sink = THREE.MathUtils.smoothstep(pr, 0.5, 0.97) // last half-viewport: sink to the waterline as the dive crossfades in
    // portrait phones: little tip (so the horizon doesn't slide out of the tall frame), but a deeper drop that
    // takes the camera through the surface near the end; the dive stage only fades in after it is under
    const phone = mobile && state.size.width < state.size.height
    cam.position.y -= (phone ? 0.75 : 0.58) * sink
    look.lerpVectors(POSE_A.look, POSE_B.look, e)
    cam.lookAt(look)
    cam.rotateY(yawLeft.current * (1 - e))
    cam.rotateX(pitchUp.current - (phone ? 0.06 : 0.32) * sink) // tip down so the near waves fill the frame
    cam.updateMatrixWorld()

    // where the sun sits on screen (follows it as the camera dives)
    u.uAspect.value = state.size.width / Math.max(1, state.size.height)
    skyV.copy(SUN).project(cam)
    u.uSunNdc.value.set(skyV.x, skyV.y)

    // touch only (no hover): direct cursor → surface
    ndc.set(pointer.x, pointer.y)
    ray.setFromCamera(ndc, cam)
    const ok = pointer.inside && ray.ray.intersectPlane(plane, hit) !== null
    const sm = sim.mat.uniforms
    sm.uWake.value = 0
    sm.uClickAmp.value = 0
    s.flashT += dt
    const down = pointer.down && ok
    if (ok) {
      const onWater = hit.z - shoreJS(hit.x) < 0.4
      if (pointer.presses !== s.presses) {
        s.onWater = onWater
        if (onWater) {
          // a press pushes into the water
          sm.uClick.value.set(hit.x, hit.z)
          sm.uClickAmp.value = 1.3
          s.flashT = 0
          u.uFlashPos.value.set(hit.x, hit.z)
        } else {
          // the sand keeps a small footprint that fades
          u.uFeet.value[s.foot].set(hit.x, hit.z, s.time, 1)
          s.foot = (s.foot + 1) % FEET
        }
      }
      if (!s.hasLast) s.last.set(hit.x, hit.z)
      const speed = Math.hypot(hit.x - s.last.x, hit.z - s.last.y)
      sm.uA.value.copy(s.last)
      sm.uB.value.set(hit.x, hit.z)
      // dragging while held carves a wake through the water
      sm.uWake.value = down && s.onWater ? Math.min(speed * 0.7, 0.4) : 0
      u.uHoldPos.value.set(hit.x, hit.z)
      s.last.set(hit.x, hit.z)
      s.hasLast = true
    } else s.hasLast = false
    s.presses = pointer.presses

    // hold: the dent deepens; release: it rebounds and rings out
    s.held = down && s.onWater ? s.held + dt : 0
    const holdTarget = s.held > 0.15 ? Math.min(1, (s.held - 0.15) / 0.6) : 0
    const prevHold = u.uHold.value
    u.uHold.value += (holdTarget - prevHold) * Math.min(1, dt * (holdTarget > prevHold ? 6 : 22))
    if (s.wasDown && !pointer.down && prevHold > 0.15) {
      sm.uClick.value.copy(u.uHoldPos.value)
      sm.uClickAmp.value = 1.3 * prevHold
    }
    s.wasDown = pointer.down
    u.uFlashT.value = s.flashT

    const steps = still ? 1 : Math.min(4, Math.max(1, Math.round(dt * 60)))
    for (let i = 0; i < steps; i++) {
      sm.uPrev.value = sim.pp.read.texture
      sim.pass.render(state.gl, sim.mat, sim.pp.write)
      sim.pp.swap()
      sm.uWake.value = 0
      sm.uClickAmp.value = 0
    }
    state.gl.setRenderTarget(null)
    u.uSim.value = sim.pp.read.texture
  })

  return <points geometry={geo} material={mat} frustumCulled={false} />
}
