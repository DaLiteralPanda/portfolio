import type { ReactNode } from 'react'
import { LINKS, REPOS, SKILLS, TINKERING } from '../content'
import { AucChart, Pipeline, RecallBars, RetrievalDiagram } from './Visuals'
import Piece3D from './Piece3D'

function Project(props: { title: string; stack: string[]; repo?: string; children: ReactNode; visual?: ReactNode; dive?: boolean; extra?: ReactNode; side?: ReactNode }) {
  const body = (
    <article className={`project${props.dive ? ' project--dive' : ''}${props.dive && props.side ? ' project--split' : ''}`}>
      <h3>{props.title}</h3>
      <p className="project__stack">
        {props.stack.join(', ')}
        {props.repo && (
          <>
            {' · '}
            <a className="link" href={props.repo} target="_blank" rel="noopener noreferrer">
              {props.repo.includes('colab.research.google.com') ? 'notebook ↗' : 'code ↗'}
            </a>
          </>
        )}
      </p>
      <div className="project__text">
        {props.children}
        {!props.dive && props.side}
      </div>
      {props.dive ? (
        props.side && (
          <div className="project__side">
            {props.side}
            {props.extra}
          </div>
        )
      ) : (
        props.visual
      )}
    </article>
  )
  if (!props.dive) return body
  return (
    <div className="dive__panel" data-dive-panel>
      <div className="dive__box">{body}</div>
    </div>
  )
}

/** dive: render as panels over the underwater canvas (the 3D graphics live in the dive scene). */
export function Projects({ dive = false }: { dive?: boolean }) {
  return (
    <section className={`section${dive ? ' section--dive' : ''}`}>
      {/* the anchor sits on the heading: in the dive the section starts with a screen of lead-in padding */}
      <div id="projects" className="section__head" style={{ scrollMarginTop: '12vh' }}>
        <h2>projects</h2>
      </div>

      <Project
        title="Deep Learning-Based Image Steganalysis (SRM-CNN)"
        repo={REPOS.steganalysis}
        stack={['Python', 'TensorFlow/Keras', 'OpenCV', 'NumPy']}
        dive={dive}
        extra={<RecallBars />}
        side={
          <dl className="stats">
            <div><dt>ROC-AUC</dt><dd className="mono">0.986</dd></div>
            <div><dt>F1</dt><dd className="mono">0.94</dd></div>
            <div><dt>Unseen images</dt><dd className="mono">18,000</dd></div>
            <div><dt>Payload</dt><dd className="mono">0.1 bpp</dd></div>
          </dl>
        }
        visual={
          <div className="viz-pair">
            <Piece3D id="auc" head={['Detection ROC-AUC', '0.5 = chance']} height={300} fallback={<AucChart />} />
            <RecallBars />
          </div>
        }
      >
        <p>
          A Spatial Rich Model CNN with frozen high-pass filters and curriculum learning. It reached 0.986 ROC-AUC and
          0.94 F1 detecting 0.1 bpp LSB payloads across 18,000 unseen BOSSBase images.
        </p>
        <p>
          A Canny-edge-adaptive embedding attack collapsed detection AUC from 0.986 to 0.585. Curriculum fine-tuning
          recovered it to 0.839, taking stego recall from 13% to 49% while keeping 92% recall on clean images.
        </p>
        <p>Also built a deterministic, cryptographic key-based embed/extract toolkit.</p>
      </Project>

      <Project
        title="Personal Memory Assistant"
        repo={REPOS.memory}
        stack={['Python', 'FastAPI', 'Streamlit', 'ChromaDB', 'sentence-transformers', 'CLIP', 'Tesseract OCR']}
        dive={dive}
        visual={
          <Piece3D id="retrieval" head={['One query, three signals', 'ChromaDB']} height={300} fallback={<RetrievalDiagram />} />
        }
      >
        <p>
          Multimodal semantic search over PDF, DOCX, PPTX, TXT and images in a persistent vector store. Dual retrieval
          (MiniLM for text, CLIP for images) plus SQLite-backed CLIP zero-shot auto-tagging, merging three signals into
          one ranked list.
        </p>
        <p>Also has an OCR fallback, incremental re-indexing via a file watcher, and noise filtering with a keyword boost.</p>
      </Project>

      <Project
        title="Web Scraper & Automation Script"
        repo={REPOS.scraper}
        stack={['Python', 'Selenium']}
        dive={dive}
        visual={
          <>
            <Piece3D id="scraper" head={['Browser to rows to CSV']} height={280} fallback={null} />
            <Pipeline />
          </>
        }
      >
        <p>
          Extracts structured product data from dynamic pages using WebDriver navigation and interaction, then exports
          it to CSV.
        </p>
      </Project>
    </section>
  )
}

export function Skills({ dive = false }: { dive?: boolean }) {
  return (
    <section id="skills" className={`section${dive ? ' section--dive dive__box' : ''}`}>
      <div className="section__head">
        <h2>skills</h2>
      </div>
      <div className="skills">
        <div>
          <h3 className="label">Languages</h3>
          <ul className="skill-list">{SKILLS.languages.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
        <div>
          <h3 className="label">Tools and frameworks</h3>
          <ul className="skill-list">{SKILLS.tools.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
        <div>
          <h3 className="label">Tinkering</h3>
          <ul className="tinker">{TINKERING.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
      </div>
    </section>
  )
}

export function Footer({ dive = false }: { dive?: boolean }) {
  return (
    <footer className={`footer${dive ? ' footer--dive' : ''}`}>
      <div className="footer__base">
        <span>Rishit Bhansali</span>
        <nav className="footer__links" aria-label="Elsewhere">
          <a className="link" href={LINKS.github} target="_blank" rel="noreferrer">GitHub</a>
          <a className="link" href={LINKS.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
          <a className="link" href={`mailto:${LINKS.email}`}>Email</a>
        </nav>
        <span>© {new Date().getFullYear()}</span>
      </div>
    </footer>
  )
}
