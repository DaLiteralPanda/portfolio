# Deploying the site

The site is hosted on GitHub Pages at https://daliteralpanda.github.io. Every push to `main` triggers `.github/workflows/deploy.yml`, which runs `npm ci` and `npm run build` and publishes `dist/`.

## First-time setup
1. On GitHub, create a new **public** repo named exactly **`DaLiteralPanda.github.io`**, empty (no README, licence or .gitignore). That name makes Pages serve the site at the root of the domain, which the site's `/resume.pdf` and other root links rely on.
2. In this folder, push to it:
   ```
   git remote add origin https://github.com/DaLiteralPanda/DaLiteralPanda.github.io.git
   git push -u origin main
   ```
3. In the repo, open **Settings → Pages**, and under **Build and deployment → Source** choose **GitHub Actions**.
4. Open the **Actions** tab. If the first run failed because Pages wasn't turned on yet, choose **Re-run all jobs**. The site is live a minute or two after it goes green.

## Updating
- Commit and push to `main`. The workflow redeploys on its own.
- **Resume:** replace `public/resume.pdf` (keep the name), commit and push. Pages caches files for about 10 minutes, so the new file can take a few minutes to show up.
- **Project code links:** they're in `REPOS` in `src/content.ts`.

## Custom domain (optional)
1. Buy a domain (for example `rishitbhansali.dev`).
2. In **Settings → Pages → Custom domain**, enter it. At your registrar, add the DNS records GitHub shows (four A records for the apex domain, or a CNAME to `daliteralpanda.github.io` for `www`).
3. Tick **Enforce HTTPS** once it's available.
4. Add a file `public/CNAME` containing just the domain, so every deploy keeps it.
5. Set `VITE_SITE_URL` in `.env.production` to the new address, then update the live link in `README.md`.

## After deploying
- Paste the link into LinkedIn's Post Inspector (linkedin.com/post-inspector) to check the preview card.
- Open it on a real phone and a laptop, and click the Resume link and the bottle.
