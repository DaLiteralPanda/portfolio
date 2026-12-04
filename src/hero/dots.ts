import * as THREE from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'

/**
 * Geometry → dots. Turns any Object3D (procedural meshes, or a loaded glTF scene) into a dot cloud that
 * matches the beach: points sampled uniformly over the surface, then thinned and shaded by callbacks, so
 * stripes and panels are drawn with dot density / brightness rather than colour.
 *
 *   const dots = new DotBuilder()
 *   dots.addSurface(mesh, 4000, { density: (p) => stripe(p) ? 1 : 0.5, bright: (p, n) => ... })
 *   dots.addLine([a, b, c], 300, { bright: () => 1 })
 *   const geometry = dots.build()   // attributes: position, aBright, aFlutter, aPhase, aSize, aTag, aRand, aScatter
 *
 * For a glTF: `dots.addSurface(gltf.scene, n, ...)` (meshes are merged in world space, area-weighted).
 */
export type DotFn = (p: THREE.Vector3, n: THREE.Vector3) => number
export type DotOpts = {
  /** 0..1 keep-probability: thins dots (stripes, shadows, fades) */
  density?: DotFn
  /** brightness multiplier (default 1) */
  bright?: DotFn
  /** 0..1 how much the point flutters in the wind (default 0) */
  flutter?: DotFn
  /** phase for the flutter wave (default 0) */
  phase?: DotFn
  /** dot size multiplier (default 1): finer dots for small detail such as lettering */
  size?: DotFn
  /** a per-dot tag (default 0), so one prop can be animated on its own in the shader */
  tag?: DotFn
}

const LIGHT = new THREE.Vector3(-0.45, 0.6, 0.65).normalize() // the scene's light, shared with the ocean

/** Lambert-ish shading against the scene light, softened so the backs of things still read. */
export const shadeLambert = (n: THREE.Vector3, ambient = 0.35) => ambient + (1 - ambient) * Math.max(0, n.dot(LIGHT))

export class DotBuilder {
  private pos: number[] = []
  private bright: number[] = []
  private flutter: number[] = []
  private phase: number[] = []
  private size: number[] = []
  private tag: number[] = []

  private push(p: THREE.Vector3, n: THREE.Vector3, o: DotOpts) {
    if (o.density && Math.random() > o.density(p, n)) return
    this.pos.push(p.x, p.y, p.z)
    this.bright.push(o.bright ? o.bright(p, n) : 1)
    this.flutter.push(o.flutter ? o.flutter(p, n) : 0)
    this.phase.push(o.phase ? o.phase(p, n) : 0)
    this.size.push(o.size ? o.size(p, n) : 1)
    this.tag.push(o.tag ? o.tag(p, n) : 0)
  }

  /** Sample the surfaces of every mesh under `obj` (world space), `count` candidates split by area. */
  addSurface(obj: THREE.Object3D, count: number, o: DotOpts = {}) {
    obj.updateMatrixWorld(true)
    const meshes: THREE.Mesh[] = []
    obj.traverse((c) => {
      const m = c as THREE.Mesh
      if (m.isMesh && m.geometry?.attributes.position) {
        meshes.push(new THREE.Mesh(m.geometry.clone().applyMatrix4(m.matrixWorld)))
      }
    })
    const areas = meshes.map((m) => surfaceArea(m.geometry))
    const total = areas.reduce((a, b) => a + b, 0) || 1
    const p = new THREE.Vector3()
    const n = new THREE.Vector3()
    meshes.forEach((m, i) => {
      const sampler = new MeshSurfaceSampler(m).build()
      const k = Math.round((count * areas[i]) / total)
      for (let j = 0; j < k; j++) {
        sampler.sample(p, n)
        this.push(p, n, o)
      }
      m.geometry.dispose()
    })
    return this
  }

  /** Dots at given points (e.g. sampled from lettering), each with the same options. */
  addPoints(points: THREE.Vector3[], normal: THREE.Vector3, o: DotOpts = {}) {
    for (const p of points) this.push(p, normal, o)
    return this
  }

  /** Dots along a polyline (ribs, poles, ropes). */
  addLine(points: THREE.Vector3[], count: number, o: DotOpts = {}, jitter = 0.004) {
    const lens = points.slice(1).map((b, i) => b.distanceTo(points[i]))
    const total = lens.reduce((a, b) => a + b, 0) || 1
    const p = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    for (let j = 0; j < count; j++) {
      let t = Math.random() * total
      let i = 0
      while (i < lens.length - 1 && t > lens[i]) t -= lens[i++]
      p.lerpVectors(points[i], points[i + 1], t / lens[i])
      p.x += (Math.random() - 0.5) * jitter
      p.y += (Math.random() - 0.5) * jitter
      p.z += (Math.random() - 0.5) * jitter
      this.push(p, up, o)
    }
    return this
  }

  get count() {
    return this.pos.length / 3
  }

  /** Bake into a BufferGeometry. `aScatter` gives each dot a loose start position for the load-in. */
  build() {
    const n = this.count
    const g = new THREE.BufferGeometry()
    const rnd = new Float32Array(n)
    const scatter = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      rnd[i] = Math.random()
      scatter[i * 3] = this.pos[i * 3] + (Math.random() - 0.5) * 1.6
      scatter[i * 3 + 1] = this.pos[i * 3 + 1] + 1.2 + Math.pow(Math.random(), 0.7) * 5
      scatter[i * 3 + 2] = this.pos[i * 3 + 2] + (Math.random() - 0.5) * 1.6
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('aBright', new THREE.Float32BufferAttribute(this.bright, 1))
    g.setAttribute('aFlutter', new THREE.Float32BufferAttribute(this.flutter, 1))
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(this.phase, 1))
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(this.size, 1))
    g.setAttribute('aTag', new THREE.Float32BufferAttribute(this.tag, 1))
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1))
    g.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3))
    return g
  }
}

function surfaceArea(g: THREE.BufferGeometry) {
  const pos = g.attributes.position
  const idx = g.index
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  let area = 0
  const tri = idx ? idx.count / 3 : pos.count / 3
  for (let i = 0; i < tri; i++) {
    const [i0, i1, i2] = idx ? [idx.getX(i * 3), idx.getX(i * 3 + 1), idx.getX(i * 3 + 2)] : [i * 3, i * 3 + 1, i * 3 + 2]
    a.fromBufferAttribute(pos, i0)
    b.fromBufferAttribute(pos, i1)
    c.fromBufferAttribute(pos, i2)
    area += b.sub(a).cross(c.sub(a)).length() / 2
  }
  return area
}
