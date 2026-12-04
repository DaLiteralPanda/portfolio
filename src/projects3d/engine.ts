import * as THREE from 'three'
import { makePiece, type PieceId, type PieceImpl } from './pieces'

/**
 * One WebGL context for every project piece: a fixed, transparent, click-through canvas that renders
 * each registered piece into the screen rect of its placeholder (viewport + scissor), only while at
 * least one placeholder is on screen.
 */
type Entry = {
  el: HTMLElement
  impl: PieceImpl
  visible: boolean
  t0: number | null
  hover: { x: number; y: number; inside: boolean }
  labels: { el: HTMLSpanElement; at: THREE.Vector3 }[]
  off: () => void
}

const MAX_DPR = 1.5

class Engine {
  renderer: THREE.WebGLRenderer
  entries = new Set<Entry>()
  io: IntersectionObserver
  raf = 0
  last = 0
  tmp = new THREE.Vector3()

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setClearColor(0x000000, 0)
    const c = this.renderer.domElement
    c.className = 'pieces-canvas'
    c.setAttribute('aria-hidden', 'true')
    ;(document.querySelector('main') ?? document.body).appendChild(c)
    this.resize()
    window.addEventListener('resize', this.resize)
    this.io = new IntersectionObserver((list) => {
      for (const e of list) for (const en of this.entries) if (en.el === e.target) en.visible = e.isIntersecting
      this.kick()
    })
  }

  resize = () => {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR))
    this.renderer.setSize(window.innerWidth, window.innerHeight, false)
    this.renderer.domElement.style.width = '100vw'
    this.renderer.domElement.style.height = '100vh'
  }

  add(id: PieceId, el: HTMLElement) {
    const impl = makePiece(id)
    const entry: Entry = { el, impl, visible: false, t0: null, hover: { x: 0, y: 0, inside: false }, labels: [], off: () => {} }
    entry.labels = impl.labels.map((l) => {
      const s = document.createElement('span')
      s.className = 'piece-label'
      s.textContent = l.text
      el.appendChild(s)
      return { el: s, at: l.at }
    })
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      entry.hover.x = ((e.clientX - r.left) / r.width) * 2 - 1
      entry.hover.y = -(((e.clientY - r.top) / r.height) * 2 - 1)
      entry.hover.inside = true
    }
    const leave = () => (entry.hover.inside = false)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    entry.off = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
    this.entries.add(entry)
    this.io.observe(el)
    return () => {
      this.io.unobserve(el)
      entry.off()
      entry.labels.forEach((l) => l.el.remove())
      entry.impl.dispose()
      this.entries.delete(entry)
      this.kick()
    }
  }

  kick() {
    if (!this.raf && [...this.entries].some((e) => e.visible)) {
      this.last = performance.now()
      this.raf = requestAnimationFrame(this.frame)
    }
  }

  frame = (now: number) => {
    this.raf = 0
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    const r = this.renderer
    const H = window.innerHeight
    r.setScissorTest(false)
    r.clear()
    r.setScissorTest(true)
    let any = false
    for (const e of this.entries) {
      if (!e.visible) continue
      any = true
      const rect = e.el.getBoundingClientRect()
      if (rect.bottom < 0 || rect.top > H || rect.width < 2) continue
      if (e.t0 === null) e.t0 = now
      const t = (now - e.t0) / 1000
      r.setViewport(rect.left, H - rect.bottom, rect.width, rect.height)
      r.setScissor(rect.left, H - rect.bottom, rect.width, rect.height)
      e.impl.camera.aspect = rect.width / rect.height
      e.impl.camera.updateProjectionMatrix()
      e.impl.update(t, dt, e.hover)
      r.render(e.impl.scene, e.impl.camera)
      for (const l of e.labels) {
        this.tmp.copy(l.at).applyMatrix4(e.impl.group.matrixWorld).project(e.impl.camera)
        l.el.style.transform = `translate(${((this.tmp.x + 1) / 2) * rect.width}px, ${((1 - this.tmp.y) / 2) * rect.height}px)`
        l.el.style.opacity = String(e.impl.labelOpacity(t))
      }
    }
    if (any) this.raf = requestAnimationFrame(this.frame)
    else {
      r.setScissorTest(false)
      r.clear()
    }
  }
}

let engine: Engine | null = null
export function register(id: PieceId, el: HTMLElement) {
  engine ??= new Engine()
  return engine.add(id, el)
}
