import * as THREE from 'three'

export type PieceId = 'auc' | 'retrieval' | 'scraper'
export type Hover = { x: number; y: number; inside: boolean }
export type PieceImpl = {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  group: THREE.Group
  labels: { text: string; at: THREE.Vector3 }[]
  update: (t: number, dt: number, hover: Hover) => void
  labelOpacity: (t: number) => number
  dispose: () => void
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3)
const easeInOut = (x: number) => {
  const t = clamp01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function base(camPos: [number, number, number], look: [number, number, number], fov = 30) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 100)
  camera.position.set(...camPos)
  camera.lookAt(...look)
  const group = new THREE.Group()
  scene.add(group)
  const key = new THREE.DirectionalLight('#fff', 2.2)
  key.position.set(-3, 5, 4)
  const rim = new THREE.DirectionalLight('#fff', 0.7)
  rim.position.set(4, 2, -3)
  scene.add(key, rim, new THREE.AmbientLight('#fff', 0.12))
  const disposables: { dispose: () => void }[] = []
  const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x)
  return { scene, camera, group, track, dispose: () => disposables.forEach((d) => d.dispose()) }
}

/**
 * Translucent "dot-matrix" fill: a world-space dot grid on each face, brighter toward the top of a column,
 * so solids read like the dot sheet / particle heroes. Pair with bright edge lines.
 */
function dotFill(opts: { density?: number; alpha?: number } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uDensity: { value: opts.density ?? 16 }, uAlpha: { value: opts.alpha ?? 0.75 } },
    vertexShader: `
      varying vec3 vW;
      varying vec3 vN;
      varying float vH;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vH = uv.y;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float uDensity;
      uniform float uAlpha;
      varying vec3 vW;
      varying vec3 vN;
      varying float vH;
      void main(){
        vec3 a = abs(vN);
        vec2 q = a.x > a.y && a.x > a.z ? vW.zy : (a.y > a.z ? vW.xz : vW.xy);
        vec2 g = fract(q * uDensity) - 0.5;
        float dotm = smoothstep(0.2, 0.08, length(g));
        float lit = 0.35 + 0.65 * max(dot(vN, normalize(vec3(-0.4, 0.8, 0.5))), 0.0);
        float a2 = (dotm * (0.55 + 0.45 * vH) + 0.05) * lit * uAlpha;
        gl_FragColor = vec4(vec3(1.0), a2);
      }`,
  })
}

/** Small cursor tilt, applied directly (no easing) so it tracks tightly. */
function tilt(group: THREE.Group, hover: Hover, yaw = 0.28, pitch = 0.14, baseYaw = 0) {
  group.rotation.y = baseYaw + (hover.inside ? hover.x * yaw : 0)
  group.rotation.x = hover.inside ? -hover.y * pitch : 0
}

/* ---------- 1. ROC-AUC columns with a dashed chance plane ---------- */
function aucPiece(): PieceImpl {
  const b = base([4.8, 3.3, 6.6], [0, 1.05, 0])
  const H = 2.6
  const boxGeo = b.track(new THREE.BoxGeometry(0.58, 1, 0.58).translate(0, 0.5, 0))
  const edgeGeo = b.track(new THREE.EdgesGeometry(boxGeo))
  const solid = b.track(dotFill({ density: 14 }))
  const edgeMat = b.track(new THREE.LineBasicMaterial({ color: '#ffffff' }))
  const bars = [-1.05, 0, 1.05].map((x) => {
    const m = new THREE.Mesh(boxGeo, solid)
    m.add(new THREE.LineSegments(edgeGeo, edgeMat))
    m.position.x = x
    m.scale.y = 0.001
    b.group.add(m)
    return m
  })
  const grid = new THREE.GridHelper(3.4, 10, 0x3a3a3a, 0x1e1e1e)
  b.track(grid.geometry)
  b.group.add(grid)
  // chance plane at AUC 0.5
  const pg = b.track(new THREE.PlaneGeometry(3.4, 1.6).rotateX(-Math.PI / 2))
  const pm = b.track(new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide }))
  const plane = new THREE.Mesh(pg, pm)
  plane.position.y = 0.5 * H
  const pts = [
    [-1.7, 0, -0.8], [1.7, 0, -0.8], [1.7, 0, 0.8], [-1.7, 0, 0.8], [-1.7, 0, -0.8],
  ].map((p) => new THREE.Vector3(...(p as [number, number, number])))
  const dg = b.track(new THREE.BufferGeometry().setFromPoints(pts))
  const dm = b.track(new THREE.LineDashedMaterial({ color: '#bbbbbb', dashSize: 0.09, gapSize: 0.07 }))
  const dash = new THREE.Line(dg, dm)
  dash.computeLineDistances()
  plane.add(dash)
  b.group.add(plane)
  return {
    ...b,
    labels: [
      { text: '0.986', at: new THREE.Vector3(-1.05, 0.986 * H + 0.2, 0) },
      { text: '0.585', at: new THREE.Vector3(0, 0.585 * H + 0.2, 0) },
      { text: '0.839', at: new THREE.Vector3(1.05, 0.839 * H + 0.2, 0) },
      { text: 'baseline', at: new THREE.Vector3(-1.05, -0.12, 0.75) },
      { text: 'attack', at: new THREE.Vector3(0, -0.12, 0.75) },
      { text: 'fine-tune', at: new THREE.Vector3(1.05, -0.12, 0.75) },
      { text: '0.5 chance', at: new THREE.Vector3(-2.15, 0.5 * H, 0.8) },
    ],
    update(t, _dt, hover) {
      bars[0].scale.y = Math.max(0.001, 0.986 * H * easeOut(t / 0.9))
      // under attack: rises to the baseline, then visibly collapses
      const rise = 0.986 * easeOut((t - 0.3) / 0.8)
      const fall = (0.986 - 0.585) * Math.pow(clamp01((t - 1.4) / 0.55), 2)
      bars[1].scale.y = Math.max(0.001, (rise - fall) * H)
      bars[2].scale.y = Math.max(0.001, 0.839 * H * easeOut((t - 2.0) / 0.8))
      tilt(b.group, hover)
    },
    labelOpacity: (t) => clamp01((t - 2.4) / 0.5),
  }
}

/* ---------- 2. Three signals converging into one ranked column ---------- */
function retrievalPiece(): PieceImpl {
  const b = base([0.4, 0.6, 7.4], [0, 0, 0])
  const clusters = [
    { c: new THREE.Vector3(-1.6, 1.0, 0.3), text: 'text · minilm' },
    { c: new THREE.Vector3(-1.9, 0, -0.5), text: 'images · clip' },
    { c: new THREE.Vector3(-1.5, -1.0, 0.2), text: 'tags · zero-shot' },
  ]
  const pos: number[] = []
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())
  clusters.forEach(({ c }) => {
    for (let i = 0; i < 260; i++) pos.push(c.x + gauss() * 0.17, c.y + gauss() * 0.14, c.z + gauss() * 0.17)
  })
  const pg = b.track(new THREE.BufferGeometry())
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const pmat = b.track(new THREE.PointsMaterial({ color: '#fff', size: 0.035, transparent: true, opacity: 0.85 }))
  const cloud = new THREE.Points(pg, pmat)
  b.group.add(cloud)

  const query = new THREE.Vector3(-3.0, 0, 0.6)
  const merge = new THREE.Vector3(0.25, 0, 0)
  const colTop = new THREE.Vector3(1.45, 0.82, 0)
  const qGeo = b.track(new THREE.SphereGeometry(0.07, 12, 8))
  const qMat = b.track(new THREE.MeshBasicMaterial({ color: '#fff' }))
  const q = new THREE.Mesh(qGeo, qMat)
  q.position.copy(query)
  b.group.add(q)
  const ringGeo = b.track(new THREE.TorusGeometry(0.16, 0.012, 6, 32))
  const ringMat = b.track(new THREE.MeshBasicMaterial({ color: '#fff' }))
  const ring = new THREE.Mesh(ringGeo, ringMat)
  ring.position.copy(merge)
  b.group.add(ring)

  const line = (a: THREE.Vector3, c: THREE.Vector3, stage: number) => {
    const g = b.track(new THREE.BufferGeometry().setFromPoints([a, c]))
    const m = b.track(new THREE.LineBasicMaterial({ color: '#fff', transparent: true, opacity: 0.2 }))
    const l = new THREE.Line(g, m)
    b.group.add(l)
    return { m, stage }
  }
  const lines = [
    ...clusters.map((c) => line(query, c.c, 0)),
    ...clusters.map((c) => line(c.c, merge, 1)),
    line(merge, new THREE.Vector3(1.0, 0, 0), 2),
  ]
  // ranked column of five results
  const boxGeo = b.track(new THREE.BoxGeometry(1, 0.22, 0.12))
  const edgeGeo = b.track(new THREE.EdgesGeometry(boxGeo))
  const fill = b.track(new THREE.MeshStandardMaterial({ color: '#e6e6e3', flatShading: true }))
  const dark = b.track(new THREE.MeshBasicMaterial({ color: '#0d0d0d' }))
  const edge = b.track(new THREE.LineBasicMaterial({ color: '#9a9a9a' }))
  const ranks = [0, 1, 2, 3, 4].map((i) => {
    const m = new THREE.Mesh(boxGeo, i === 0 ? fill : dark)
    m.add(new THREE.LineSegments(edgeGeo, edge))
    m.scale.x = 1 - i * 0.12
    m.position.set(colTop.x - (i * 0.12) / 2 + 0.05, colTop.y - i * 0.4, 0)
    b.group.add(m)
    return m
  })
  let hoverT = 0
  return {
    ...b,
    labels: [
      ...clusters.map((c) => ({ text: c.text, at: c.c.clone().add(new THREE.Vector3(0.15, 0.42, 0)) })),
      { text: 'query', at: query.clone().add(new THREE.Vector3(-0.1, 0.3, 0)) },
      { text: 'ranked', at: colTop.clone().add(new THREE.Vector3(-0.3, 0.42, 0)) },
    ],
    update(t, dt, hover) {
      cloud.rotation.y = Math.sin(t * 0.3) * 0.05
      hoverT = hover.inside ? hoverT + dt : 0
      // on hover: the query pulses and the wires light up stage by stage (looping)
      const ph = (hoverT % 1.8) / 1.8
      q.scale.setScalar(hover.inside ? 1 + 0.6 * Math.max(0, Math.sin(ph * Math.PI * 4)) * (ph < 0.25 ? 1 : 0) : 1)
      for (const l of lines) {
        const start = 0.2 + l.stage * 0.22
        const lit = hover.inside ? Math.max(0, 1 - Math.abs(ph - start - 0.08) / 0.14) : 0
        l.m.opacity = 0.2 + 0.8 * lit
      }
      ringMat.color.setScalar(hover.inside && ph > 0.55 && ph < 0.75 ? 1 : 0.6)
      ranks[0].scale.y = hover.inside && ph > 0.72 && ph < 0.9 ? 1.3 : 1
      tilt(b.group, hover, 0.3, 0.16)
    },
    labelOpacity: (t) => clamp01(t / 0.6),
  }
}

/* ---------- 3. Fanned browser windows; rows lift off into a CSV grid ---------- */
function scraperPiece(): PieceImpl {
  const b = base([0.7, 0.9, 6.0], [0.1, 0, 0], 22)
  const W = 1.7
  const Hh = 1.15
  const ROWS = 6
  const winGeo = b.track(new THREE.BoxGeometry(W, Hh, 0.02))
  const winEdge = b.track(new THREE.EdgesGeometry(winGeo))
  const face = b.track(new THREE.MeshBasicMaterial({ color: '#161616' }))
  const edgeMat = b.track(new THREE.LineBasicMaterial({ color: '#ffffff' }))
  const dimEdge = b.track(new THREE.LineBasicMaterial({ color: '#9a9a9a' }))
  const rowGeo = b.track(new THREE.BoxGeometry(1, 0.05, 0.02))
  const rowMat = b.track(new THREE.MeshBasicMaterial({ color: '#f2f2ef' }))
  const dimRow = b.track(new THREE.MeshBasicMaterial({ color: '#6a6a6a' }))
  const rowWidths = [0.95, 0.7, 1.2, 0.85, 1.05, 0.6]
  const rowY = (i: number) => Hh / 2 - 0.3 - i * 0.14
  const windows = [3, 2, 1, 0].map((k) => {
    const g = new THREE.Group()
    const m = new THREE.Mesh(winGeo, face)
    m.add(new THREE.LineSegments(winEdge, k === 0 ? edgeMat : dimEdge))
    g.add(m)
    // title bar line
    const bar = new THREE.Mesh(rowGeo, k === 0 ? rowMat : dimRow)
    bar.scale.set(W - 0.1, 0.4, 1)
    bar.position.set(0, Hh / 2 - 0.1, 0.012)
    g.add(bar)
    if (k > 0)
      for (let i = 0; i < ROWS; i++) {
        const r = new THREE.Mesh(rowGeo, dimRow)
        r.scale.x = rowWidths[i]
        r.position.set(-W / 2 + 0.12 + rowWidths[i] / 2, rowY(i), 0.012)
        g.add(r)
      }
    g.position.set(-1.05 - k * 0.14, k * 0.09, -k * 0.38)
    g.rotation.y = 0.38 + k * 0.05
    b.group.add(g)
    return g
  })
  const front = windows[windows.length - 1]
  // CSV grid
  const csv = new THREE.Group()
  csv.position.set(1.35, 0, 0.25)
  csv.rotation.y = -0.22
  const gridPts: THREE.Vector3[] = []
  const cw = [0.45, 0.45, 0.45]
  const gx0 = -0.675
  const gy0 = rowY(0) + 0.07
  for (let i = 0; i <= ROWS; i++) gridPts.push(new THREE.Vector3(gx0, gy0 - i * 0.14, 0), new THREE.Vector3(gx0 + 1.35, gy0 - i * 0.14, 0))
  let x = gx0
  for (let c = 0; c <= cw.length; c++) {
    gridPts.push(new THREE.Vector3(x, gy0, 0), new THREE.Vector3(x, gy0 - ROWS * 0.14, 0))
    x += cw[c] ?? 0
  }
  const gg = b.track(new THREE.BufferGeometry().setFromPoints(gridPts))
  csv.add(new THREE.LineSegments(gg, dimEdge))
  b.group.add(csv)
  // scan line over the front window
  const scanGeo = b.track(new THREE.PlaneGeometry(W, 0.012))
  const scanMat = b.track(new THREE.MeshBasicMaterial({ color: '#fff', transparent: true }))
  const scan = new THREE.Mesh(scanGeo, scanMat)
  front.add(scan)
  // the rows that travel
  const movers = rowWidths.map((w, i) => {
    const m = new THREE.Mesh(rowGeo, rowMat)
    m.scale.x = w
    b.group.add(m)
    return { m, w, i }
  })
  b.group.updateMatrixWorld(true)
  const from = new THREE.Vector3()
  const to = new THREE.Vector3()
  const qa = new THREE.Quaternion()
  const qb = new THREE.Quaternion()
  const inv = new THREE.Matrix4()
  return {
    ...b,
    labels: [
      { text: 'webdriver', at: new THREE.Vector3(-1.5, Hh / 2 + 0.55, -0.6) },
      { text: 'csv', at: new THREE.Vector3(1.0, rowY(0) + 0.32, 0.4) },
    ],
    update(t, _dt, hover) {
      tilt(b.group, hover, 0.26, 0.12)
      b.group.updateMatrixWorld(true)
      inv.copy(b.group.matrixWorld).invert()
      const cyc = t % 6.5
      const scanT = clamp01((cyc - 0.4) / 1.9)
      scan.position.set(0, Hh / 2 - 0.22 - scanT * (Hh - 0.3), 0.015)
      scanMat.opacity = cyc < 0.4 || scanT >= 1 ? 0 : 1
      const reset = clamp01((cyc - 5.6) / 0.6)
      for (const r of movers) {
        // row i leaves the window when the scan passes it, arcs over, lands in CSV row i
        const leave = 0.4 + ((Hh / 2 - 0.22 - rowY(r.i)) / (Hh - 0.3)) * 1.9
        const k = easeInOut((cyc - leave) / 0.7) * (1 - reset)
        from.set(-W / 2 + 0.12 + r.w / 2, rowY(r.i), 0.012)
        front.localToWorld(from)
        from.applyMatrix4(inv)
        to.set(gx0 + 0.675, rowY(r.i), 0.01)
        csv.localToWorld(to)
        to.applyMatrix4(inv)
        r.m.position.lerpVectors(from, to, k)
        r.m.position.y += Math.sin(k * Math.PI) * 0.35
        r.m.position.z += Math.sin(k * Math.PI) * 0.4
        front.getWorldQuaternion(qa)
        csv.getWorldQuaternion(qb)
        const gq = b.group.getWorldQuaternion(new THREE.Quaternion()).invert()
        r.m.quaternion.copy(gq.multiply(qa.slerp(qb, k)))
        r.m.scale.x = r.w + (1.3 - r.w) * k
      }
    },
    labelOpacity: (t) => clamp01(t / 0.6),
  }
}

export function makePiece(id: PieceId): PieceImpl {
  return id === 'auc' ? aucPiece() : id === 'retrieval' ? retrievalPiece() : scraperPiece()
}
