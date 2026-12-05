# Rishit Bhansali — portfolio site

A single-page portfolio. A dot-cloud beach hero dives into an underwater scroll scene where the projects are found. Everything is drawn as white additive dots on pure black (#000).

## Stack and commands
- React 19, Vite 8, TypeScript, three.js 0.187, @react-three/fiber. Custom GLSL point shaders.
- Node comes from fnm. In PowerShell, run `fnm env --use-on-cd | Out-String | Invoke-Expression` first.
- Run `npm run dev` for the dev server (http://localhost:5173, config `dev` in `.claude/launch.json`).
- Run `npm run build` to type-check (`tsc --noEmit`) and build. It must pass before any change counts as done.
- The GitHub repo `DaLiteralPanda/portfolio` is the primary copy, and this folder is only a working copy. Work on `dev`: pull first, then commit and push finished work there. `main` is production, and a push to it deploys the live site. Merge `dev` into `main` only when Rishit asks. Commit only your own files (`git add <paths>`), under Rishit's name. Never add Claude co-author or attribution lines to commits or PRs. `CLAUDE.md` and `.claude/launch.json` are committed, so a fresh clone has everything (`.claude/settings.local.json` stays ignored).
- Deploying: GitHub Pages via `.github/workflows/deploy.yml` (repo `DaLiteralPanda/portfolio`, served under `/portfolio/`: the build `base` in `vite.config.ts`, so public-file URLs must use `import.meta.env.BASE_URL`). The project code links live in `REPOS` in `src/content.ts`. The link-preview tags in `index.html` hold the site URL directly. There are no `.env` files: all `.env*` are gitignored, so never put secrets in committed files. The preview image is `public/og.jpg`.

## Layout
- `src/App.tsx`: renders the Hero, then the Dive with the sections inside. Without WebGL, or with reduced motion on, it shows a static layout instead.
- `src/content.ts`: all copy (projects, skills, links).
- `src/hero/*`: the beach scene.
  - `Ocean.tsx`: water, with a GPU wave sim on top of Gerstner swells. A click presses a dent into the water. Each wave gets its own random run-up, timing and lean, shared with `bottle.ts`. Wet sand is a soft, ragged damp sheen that dries from the top down, never a hard-edged strip.
  - `Sunset.tsx`, `sky.ts`: the sun, its haze and the glitter path.
  - `BeachProps.tsx`, `beach.ts`: the umbrella, the mat, and their placement per aspect ratio.
  - `bottle.ts`, `BottleLabel.tsx`: the message-in-a-bottle. It runs a CPU physics sim (wave push and backwash, friction, rolling back down when stranded, a sand trail). The DOM "resume ↓" label is projected onto it every frame.
  - `ResumeDownload.tsx`: `RESUME_URL` / `downloadResume`. The file is `public/resume.pdf`.
  - `Hero.tsx`: the top nav (Projects, Skills, GitHub, LinkedIn, Email, Resume) and the scroll handoff into the dive. The nav is pinned for the whole page, with solid black behind the links fading out below, so text scrolling under it never collides with them.
- `src/dive/*`: the underwater scene.
  - `Dive.tsx`: a pinned stage that crossfades in over the hero.
  - `DiveCanvas.tsx`, `build.ts`: the surface seen from below, particulate, and the reef seabed.
  - `creatures.ts`: fish, the diver, stingrays, sharks, a swordfish and jellyfish. Fish schools swim on their own, whether or not the page is scrolling: they wrap around the frame and wiggle their tails.
  - The seabed screen has about 12 well-spaced reef pieces, a calm sand floor and light particulate. Rishit rejected the dense wall of about 44 pieces as too noisy, and 5 pieces as too empty. He also rejected clams and extra corals, so leave them out.
  - `state.ts`: shared scroll progress.
- `src/sections/*`: projects (with a text fade-in), skills and the footer. The page ends on the seabed screen, with the footer right under the skills lists. There's no extra scroll past them, and the camera reaches its final depth exactly at max scroll.
  - The `#projects` anchor sits on the projects heading (`.section__head`, `scrollMarginTop: 12vh`), not on the section, because the dive section opens with a full screen of lead-in padding.
- `src/lib/*`: shared hooks, the pointer, `AdaptiveDpr`, and GLSL helpers.

## Hard rules (from Rishit)
- No education details (college, degree, CGPA, schools) and no phone or location on the page. Contact is GitHub, LinkedIn, email and the resume PDF only. The email is Rishit's VIT student address, his own choice even though the domain shows the college (`LINKS.email` in `src/content.ts`).
- Copy stays plain and factual: no taglines. "Panda" is not a motif.
- Hover effects are banned. The only exception is the pointer cursor over the bottle. Clicks must visibly do something, and a click on the water dents it rather than raising a peak.
- No white flashes or "cut to negative" effects, ever.
- Dots running over the name are intentional. Don't mask them.
- Sea life and props must read clearly at normal size. Keep them out of the left text column, or dim them where they cross it. The fish ring is the exception: Rishit asked for it on the left, in the space below the second project's text.
- Recruiter path: the resume must be one obvious click (the nav "Resume" link or the bottle label).
- Keep the scroll short: projects appear about half a screen after landing, with tight gaps between them.

## Working notes
- The browser pane renders WebGL at a few fps, and the load-in takes about 60–90 s. Judge stills there, and trust Rishit's eyes for motion.
- Vite HMR sometimes serves a stale module and blanks the page. Restart the dev server when that happens.
- Two builder sessions split the work. One owns `src/hero/*`, the other owns `src/dive/*` and `src/sections/*`. Keep edits to shared files (`App.tsx`, `styles.css`) minimal.
- Resume: replace `public/resume.pdf` and keep the name. Pages caches files for about 10 minutes, so a new resume can take a few minutes to show up after deploying.
- Custom domain (not set up yet): add it in the repo's Settings → Pages, add `public/CNAME` containing the domain, set `base` in `vite.config.ts` to `'/'`, and update the URLs in the `index.html` link-preview tags and the live link in the README.
- Repo files must not mention local paths or machine details. The site lives entirely in the repo.
