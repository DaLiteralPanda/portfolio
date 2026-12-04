import * as THREE from 'three'

export const FS_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

/** One full-screen quad, reused for every simulation / post pass. */
export class FullscreenPass {
  scene = new THREE.Scene()
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  mesh: THREE.Mesh
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }
  render(gl: THREE.WebGLRenderer, material: THREE.Material, target: THREE.WebGLRenderTarget | null) {
    this.mesh.material = material
    gl.setRenderTarget(target)
    gl.render(this.scene, this.camera)
  }
  dispose() {
    this.mesh.geometry.dispose()
  }
}

export function makeRT(w: number, h: number, linear = false) {
  return new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: linear ? THREE.LinearFilter : THREE.NearestFilter,
    magFilter: linear ? THREE.LinearFilter : THREE.NearestFilter,
    depthBuffer: false,
  })
}

export class PingPong {
  read: THREE.WebGLRenderTarget
  write: THREE.WebGLRenderTarget
  constructor(w: number, h: number, linear = false) {
    this.read = makeRT(w, h, linear)
    this.write = makeRT(w, h, linear)
  }
  swap() {
    const t = this.read
    this.read = this.write
    this.write = t
  }
  dispose() {
    this.read.dispose()
    this.write.dispose()
  }
}

export function shader(fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false })
}
