import { useReducedMotion } from '../lib/hooks'

/** Detection ROC-AUC across the three stages of the SRM-CNN project. */
export function AucChart() {
  const pts = [
    { v: 0.986, label: 'Baseline', note: '0.1 bpp LSB, 18,000 unseen BOSSBase images' },
    { v: 0.585, label: 'Edge-adaptive attack', note: 'Canny-edge-adaptive embedding' },
    { v: 0.839, label: 'Curriculum fine-tune', note: 'recovered' },
  ]
  const W = 640
  const H = 260
  const pad = { l: 44, r: 24, t: 28, b: 28 }
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / (pts.length - 1)
  const y = (v: number) => pad.t + ((1 - v) / 0.5) * (H - pad.t - pad.b)
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.v)}`).join(' ')

  return (
    <div className="viz viz--auc in">
      <div className="viz__head">
        <span>Detection ROC-AUC</span>
        <span className="mono">0.5 = chance</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="ROC-AUC 0.986 at baseline, 0.585 under the edge-adaptive attack, 0.839 after curriculum fine-tuning">
        {[0.5, 0.6, 0.7, 0.8, 0.9, 1].map((g) => (
          <g key={g}>
            <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} className="grid" />
            <text x={pad.l - 10} y={y(g) + 4} textAnchor="end" className="axis">{g.toFixed(1)}</text>
          </g>
        ))}
        <path d={path} className="trace" pathLength={1} />
        {pts.map((p, i) => (
          <g key={p.label} className="pt" style={{ ['--i' as string]: i }}>
            <line x1={x(i)} x2={x(i)} y1={y(p.v)} y2={H - pad.b} className="drop" />
            <circle cx={x(i)} cy={y(p.v)} r={4.5} />
          </g>
        ))}
      </svg>
      <div className="auc-legend">
        {pts.map((p, i) => (
          <div key={p.label} style={{ ['--i' as string]: i }}>
            <div className="big mono">{p.v.toFixed(3)}</div>
            <div className="cap">{p.label}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function RecallBars() {
  const rows = [
    { label: 'Stego recall, before fine-tune', v: 13 },
    { label: 'Stego recall, after fine-tune', v: 49 },
    { label: 'Clean-image recall, after fine-tune', v: 92 },
  ]
  return (
    <div className="viz viz--bars in">
      <div className="viz__head"><span>Under the edge-adaptive attack</span></div>
      {rows.map((r, i) => (
        <div className="bar" key={r.label} style={{ ['--v' as string]: r.v / 100, ['--i' as string]: i }}>
          <span className="cap">{r.label}</span>
          <span className="bar__track"><span className="bar__fill" /></span>
          <span className="bar__num mono">{r.v}%</span>
        </div>
      ))}
    </div>
  )
}

/** Three retrieval signals merged into one ranked list. */
export function RetrievalDiagram() {
  const still = useReducedMotion()
  const ins = [
    { y: 50, a: 'text', b: 'MiniLM embeddings' },
    { y: 130, a: 'images', b: 'CLIP embeddings' },
    { y: 210, a: 'tags', b: 'CLIP zero-shot · SQLite' },
  ]
  const mx = 380
  const my = 130
  const paths = ins.map((s) => `M210,${s.y} C300,${s.y} 300,${my} ${mx - 20},${my}`)
  return (
    <div className="viz viz--merge in">
      <div className="viz__head"><span>One query, three signals</span><span className="mono">ChromaDB</span></div>
      <svg viewBox="0 0 640 260" role="img" aria-label="Text, image and tag signals merged into one ranked list">
        {ins.map((s, i) => (
          <g key={s.a}>
            <rect x={20} y={s.y - 24} width={190} height={48} className="box" />
            <text x={36} y={s.y - 3} className="lbl">{s.a}</text>
            <text x={36} y={s.y + 14} className="axis">{s.b}</text>
            <path id={`rp${i}`} d={paths[i]} className="wire" />
            {!still && (
              <circle r={2.6} className="pulse">
                <animateMotion dur={`${2.4 + i * 0.35}s`} repeatCount="indefinite" begin={`${i * 0.5}s`}>
                  <mpath href={`#rp${i}`} />
                </animateMotion>
              </circle>
            )}
          </g>
        ))}
        <circle cx={mx} cy={my} r={20} className="box" />
        <text x={mx} y={my + 4} textAnchor="middle" className="axis">merge</text>
        <line x1={mx + 20} x2={448} y1={my} y2={my} className="wire" />
        {[0, 1, 2, 3, 4].map((r) => (
          <g key={r}>
            <rect x={452} y={58 + r * 30} width={168 - r * 22} height={20} className={r === 0 ? 'rank top' : 'rank'} />
            <text x={460} y={72 + r * 30} className="axis">{String(r + 1).padStart(2, '0')}</text>
          </g>
        ))}
      </svg>
    </div>
  )
}

export function Pipeline() {
  const steps = ['WebDriver', 'Navigate', 'Interact', 'Extract', 'CSV']
  return (
    <ol className="pipeline">
      {steps.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ol>
  )
}
