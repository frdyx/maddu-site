# Deploy

The site builds to a static `dist/` and ships to Cloudflare Pages. Two paths: GitHub Action (recommended), or manual `wrangler` from your laptop. The live site at `maddu.frdyx.com` is published to Loopia with `./deploy.sh` (see below).

## Framework source: always a release, never the working checkout

Three build steps read the Máddu framework: `scripts/gen-docs.mjs` (the `/docs/reference` mirror and `framework-facts.json`), `scripts/gen-capabilities.mjs` (the `/capabilities/<verb>` pages) and `scripts/check-event-names.mjs`. The generators publish what they read, and the `../maddu` working checkout holds unreleased, untracked work. So they never read it implicitly. Name the source explicitly:

| Variable | Meaning |
|---|---|
| `MADDU_TAG=v1.158.0` | Read that release tag from the framework repo's object store (`git ls-tree` + `git cat-file`) into a temp snapshot. Read-only for the repo: no checkout, no worktree, no index or ref change. `MADDU_GIT` overrides the repo path (default `../maddu`). |
| `MADDU_REPO=<dir>` | Read an existing release snapshot. If `<dir>` is inside a git work tree with any untracked or modified file under `docs/`, `bin/`, `commands/` or `version.json`, the generators refuse. |

Rules the scripts enforce:

- Neither variable set: `npm run docs`, `npm run capabilities` and `npm run sync` fail with a message saying what to set. Inside `npm run build` (CI has no framework repo) the generators keep the committed outputs and read nothing.
- Both set: refused.
- `MADDU_TAG` must carry a matching `version.json`, so the "view source" links, which are pinned to `blob/v<version>`, point at the file the page was built from.

Regenerate by hand, then commit the outputs (`src/content/docs/`, `src/data/docs-manifest.json`, `src/data/framework-facts.json`, `src/data/capabilities-detail.json`, `public/docs-images/`):

```bash
MADDU_TAG=v1.158.0 npm run sync
# or, from a snapshot you already have:
MADDU_REPO="$LOCALAPPDATA/Temp/maddu-v1.158.0" npm run sync
```

To make a snapshot directory for other tools: `node scripts/maddu-source.mjs extract v1.158.0 [dir]` prints the directory it wrote. `node scripts/maddu-source.mjs latest-tag` prints the newest `v*` tag.

## Loopia: `./deploy.sh`

`./deploy.sh` builds and publishes to `maddu.frdyx.com` (targets in `deploy.env`). Before building it resolves the framework source:

- default: the newest `v*` tag in `../maddu`, extracted read-only into a temp snapshot that is removed on exit;
- `MADDU_TAG=v1.158.0 ./deploy.sh` pins a tag;
- `MADDU_REPO=<snapshot> ./deploy.sh` uses a snapshot you already have.

It exports `MADDU_REPO` to the build, so `gen-docs`, `gen-capabilities` and `check-event-names` all read the same release. `NOBUILD=1` skips the build and the source step; `DRYRUN=1` builds and lists what would upload.

## One-time setup

1. **Create the Cloudflare Pages project** (in the dashboard, or via CLI):

   ```bash
   npx wrangler pages project create maddu-site --production-branch=main
   ```

2. **Issue an API token** in the Cloudflare dashboard with `Cloudflare Pages — Edit` scope, then add two secrets to the GitHub repo:

   - `CLOUDFLARE_API_TOKEN` — the token from step 2
   - `CLOUDFLARE_ACCOUNT_ID` — found in the Cloudflare dashboard sidebar

3. **(Optional)** bind a custom domain to the Pages project. Cloudflare Pages handles TLS automatically.

## Automatic — GitHub Action

`.github/workflows/deploy.yml` runs on every push to `main`:

- Installs deps with `npm ci`
- Runs `bash scripts/fetch-fonts.sh` (pulls 10 IBM Plex woff2s into `public/fonts/`)
- Builds with `npm run build`
- Deploys `dist/` via `cloudflare/wrangler-action@v3`

PRs build (to validate) but don't deploy. Only pushes to `main` ship.

Concurrency is set so a new push cancels an in-flight build on the same branch — no racing deploys.

## Manual — local wrangler

If you want to deploy from your laptop:

```bash
npm ci
bash scripts/fetch-fonts.sh
npm run build
npx wrangler login                          # one-time, opens browser
npx wrangler pages deploy dist --project-name=maddu-site --branch=main
```

## Headers + caching

`public/_headers` declares cache rules per asset class:

| Path | Cache-Control |
|---|---|
| `/_astro/*` (hashed bundles) | `public, max-age=31536000, immutable` |
| `/fonts/*` | `public, max-age=31536000, immutable` |
| `/brand-*.svg` | `public, max-age=86400` |
| `*.html` | `public, max-age=0, must-revalidate` (always fresh) |

Plus security headers (`X-Frame-Options: DENY`, strict referrer policy, locked-down permissions policy, HSTS).

## Redirects

`public/_redirects` carries a couple of defensive pretty-URL redirects. None currently load-bearing — they're scaffolded for when external deep-link shapes show up.

## Things to check after first deploy

- [ ] All 8 pages reachable: `/`, `/how-it-works`, `/architecture`, `/security`, `/threat-model`, `/governance`, `/hard-rules`, `/capabilities`
- [ ] Fonts load from `/fonts/*` (Network tab, no requests to `fonts.googleapis.com` or `fonts.gstatic.com`)
- [ ] Mermaid diagrams render with color (substrate loop, architecture ontology, gauntlet, security boundary)
- [ ] Scroll-spy works on `/architecture` and `/threat-model` (right rail follows scroll)
- [ ] PageNext footers land correctly
- [ ] `X-Frame-Options: DENY` set on responses (`curl -I https://maddu.frdyx.com/` should show it)
