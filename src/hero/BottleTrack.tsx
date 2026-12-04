import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { TRAIL_N, bottleTrail, heroClock, washTrail } from './bottle'

/**
 * The bottle's track in the sand, as its own dots: two thin ridges of brighter, pushed-up sand either side of
 * its path (the sand shader thins the channel between them). Built from the shared ring buffer of path
 * points; fades over ~8 s and is wiped once the swash runs over it (washTrail).
 */
const PER = 30 // dots per ridge per path point
const vert = /* glsl */ `
uniform vec4 uTrail[${TRAIL_N}];
uniform vec2 uDir[${TRAIL_N}];
uniform float uW;
uniform float uTime;
uniform float uSize;
attribute float aSeg;
attribute float aSide;
attribute float aT;
attribute vec2 aJit;
attribute float aRand;
varying float vAlpha;
float shore(float x){ return 2.0 + 1.8 * sin(x * 0.11 + 0.6) + 0.9 * sin(x * 0.27 + 1.3) + x * 0.08; }
void main(){
  int i = int(aSeg + 0.5);
  vec4 tp = uTrail[i];
  vec2 dir = uDir[i];
  vec2 nrm = vec2(-dir.y, dir.x);
  float age = uTime - tp.z;
  float live = tp.z < 0.0 ? 0.0 : (1.0 - smoothstep(7.0, 9.5, age)) * step(0.0, age);
  // back along the path toward the previous point, out to one side, with a little scatter
  float hw = tp.w; // half-width (broad for a roll, narrow for a slide)
  float roll = hw > uW * 1.5 ? 1.0 : 0.0;
  vec2 xz = tp.xy - dir * aT * uW * 0.8 + nrm * aSide * hw * (1.05 + aJit.x * 0.12) + dir * aJit.y * uW * 0.2;
  float y = (xz.y - shore(xz.x)) * 0.11 + 0.012;
  vec4 mv = modelViewMatrix * vec4(xz.x, y, xz.y, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z;
  vAlpha = live * (1.2 + 0.5 * aRand) * (roll > 0.5 ? 0.55 : 1.0) * smoothstep(46.0, 9.0, dist);
  gl_PointSize = vAlpha < 0.003 ? 0.0 : clamp(uSize * 0.55 * (0.7 + aRand * 0.6) / dist, 1.0, uSize * 0.2);
}
`
const frag = /* glsl */ `
varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(vec3(1.0), smoothstep(0.5, 0.15, d) * vAlpha);
}
`

export default function BottleTrack({ still = false }: { still?: boolean }) {
  const gl = useThree((s) => s.gl)
  const geo = useMemo(() => {
    const n = TRAIL_N * 2 * PER
    const seg = new Float32Array(n), side = new Float32Array(n), tt = new Float32Array(n)
    const jit = new Float32Array(n * 2), rnd = new Float32Array(n)
    let k = 0
    for (let i = 0; i < TRAIL_N; i++)
      for (const sd of [-1, 1])
        for (let j = 0; j < PER; j++, k++) {
          seg[k] = i
          side[k] = sd
          tt[k] = Math.random()
          jit[k * 2] = (Math.random() + Math.random() - 1) * 1.0
          jit[k * 2 + 1] = Math.random() - 0.5
          rnd[k] = Math.random()
        }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('aSeg', new THREE.BufferAttribute(seg, 1))
    g.setAttribute('aSide', new THREE.BufferAttribute(side, 1))
    g.setAttribute('aT', new THREE.BufferAttribute(tt, 1))
    g.setAttribute('aJit', new THREE.BufferAttribute(jit, 2))
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1))
    return g
  }, [])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTrail: { value: bottleTrail.pts },
          uDir: { value: bottleTrail.dir },
          uW: bottleTrail.width,
          uTime: { value: 0 },
          uSize: { value: 22 * gl.getPixelRatio() },
        },
      }),
    [gl],
  )
  useEffect(
    () => () => {
      geo.dispose()
      mat.dispose()
    },
    [geo, mat],
  )
  useFrame((state) => {
    if (!still) washTrail(heroClock.t)
    mat.uniforms.uTime.value = heroClock.t
    mat.uniforms.uSize.value = 22 * state.gl.getPixelRatio()
  })
  return <points geometry={geo} material={mat} frustumCulled={false} />
}
