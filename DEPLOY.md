# Deploying the site

The site builds to static files in `dist/`, so any static host works. Vercel and Netlify are already set up (`vercel.json`, `netlify.toml`): both run `npm run build`, publish `dist/`, and cache the hashed assets forever while always serving the newest `resume.pdf`.

## Before the first deploy
1. **Project code links:** fill in each project's GitHub URL in `REPOS` in `src/content.ts`. A project shows its "code ↗" link only once its URL is set.
2. **Site address:** set `VITE_SITE_URL` in `.env.production` to the real address, with no trailing slash. The link-preview tags (the card LinkedIn shows when someone shares the link) use it. Rebuild after changing it.

## Vercel (recommended)
1. Push this folder to a GitHub repo. It isn't a git repo yet: run `git init`, commit, then create the repo on GitHub and push.
2. On vercel.com, sign in with GitHub, choose **Add New → Project**, and pick the repo. The settings are read from `vercel.json`, so just press **Deploy**.
3. Every push to the main branch redeploys the site.

Without GitHub: `npx vercel` from this folder deploys straight from your machine.

## Custom domain
Buy one (for example `rishitbhansali.dev`), add it under the project's **Settings → Domains** on Vercel, and set the DNS records it shows you at your registrar. Then update `VITE_SITE_URL` and redeploy.

## After deploying
- Paste the link into LinkedIn's Post Inspector (linkedin.com/post-inspector) to check the preview card.
- Open it on a real phone and a laptop, and click the Resume link and the bottle.
- To update the resume, replace `public/resume.pdf` (keep the name) and redeploy.
