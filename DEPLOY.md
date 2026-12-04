# Deploying the site

The site is hosted on GitHub Pages at https://daliteralpanda.github.io/portfolio/ (repo `DaLiteralPanda/portfolio`). Every push to `main` triggers `.github/workflows/deploy.yml`, which runs `npm ci` and `npm run build` and publishes `dist/`.

## First-time setup
1. The repo is `https://github.com/DaLiteralPanda/portfolio` (public). Because it isn't named `DaLiteralPanda.github.io`, Pages serves it under `/portfolio/`. `base` in `vite.config.ts` handles that, so all assets and the resume link include the prefix.
2. Push this folder to it: `git push -u origin main` (the `origin` remote is already set).
3. In the repo, open **Settings → Pages**, and under **Build and deployment → Source** choose **GitHub Actions**.
4. Open the **Actions** tab. If the first run failed because Pages wasn't turned on yet, choose **Re-run all jobs**. The site is live a minute or two after it goes green.
5. To test the production build locally: `npm run build`, then `npm run preview`, and open http://localhost:4173/portfolio/.

## Starting from scratch (new machine, or the folder is gone)
```
git clone https://github.com/DaLiteralPanda/portfolio.git panda-portifolio
cd panda-portifolio
git switch dev
npm install
npm run dev
```
Clone into `C:\Users\rishit\Desktop\Programming\panda-portifolio` and Claude Code's project memory reattaches on its own. Everything else, including `CLAUDE.md` and the dev-server config, is in the repo.

## Updating
- Commit and push to `main`. The workflow redeploys on its own.
- **Resume:** replace `public/resume.pdf` (keep the name), commit and push. Pages caches files for about 10 minutes, so the new file can take a few minutes to show up.
- **Project code links:** they're in `REPOS` in `src/content.ts`.

## Custom domain (optional)
1. Buy a domain (for example `rishitbhansali.dev`).
2. In **Settings → Pages → Custom domain**, enter it. At your registrar, add the DNS records GitHub shows (four A records for the apex domain, or a CNAME to `daliteralpanda.github.io` for `www`).
3. Tick **Enforce HTTPS** once it's available.
4. Add a file `public/CNAME` containing just the domain, so every deploy keeps it.
5. With a custom domain the site is served at the root, so set `base` in `vite.config.ts` back to `'/'`, set `VITE_SITE_URL` in `.env.production` to the new address, and update the live link in `README.md`.

## After deploying
- Paste the link into LinkedIn's Post Inspector (linkedin.com/post-inspector) to check the preview card.
- Open it on a real phone and a laptop, and click the Resume link and the bottle.
