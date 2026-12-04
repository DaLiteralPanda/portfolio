# rishit bhansali - portfolio

My portfolio site. A beach drawn entirely in white dots on black dives into an underwater scene, where the projects are.

**Live:** https://daliteralpanda.github.io/portfolio/

![The beach hero: a dot-cloud sunset, umbrella and message-in-a-bottle](public/og.jpg)

## What's in it
- **Beach hero:** ocean swells with a GPU wave simulation layered on top. Each wave's run-up, timing and angle is randomised, and wet sand dries out patchily as the water pulls back. Click the water to press a dent into it.
- **Message in a bottle:** a small rigid-body simulation running on the CPU. The bottle is pushed by the waves and dragged back by the backwash, it slides and rolls with friction, it rolls back down the slope when stranded, and it leaves grooves in the sand. Click it to download my resume.
- **The dive:** scrolling crossfades from the beach into a pinned underwater scene. The camera's depth follows the scroll, past fish schools, sharks, stingrays and jellyfish, down to a reef on the seabed.
- **Fallback:** without WebGL, or with reduced motion turned on, the site shows a static layout with the same content.

Everything is drawn with custom GLSL point shaders: surfaces are sampled into dots and rendered additively.

## Stack
React 19 · TypeScript · Vite · three.js · @react-three/fiber · GLSL

## Run it
```bash
git clone https://github.com/DaLiteralPanda/portfolio.git
cd portfolio
git switch dev
npm install
npm run dev     # http://localhost:5173
npm run build   # type-check and production build into dist/
```

## Branches and deploys
- `dev`: day-to-day work.
- `main`: production. Every push to `main` builds the site and deploys it to GitHub Pages through `.github/workflows/deploy.yml`.

## Layout
- `src/hero/`: the beach (ocean, sun, props, bottle simulation, nav)
- `src/dive/`: the underwater scene and its creatures
- `src/sections/`: projects, skills and footer
- `src/content.ts`: all of the copy and links
