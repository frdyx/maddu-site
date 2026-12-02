# Deploy

The site builds to a static `dist/`. **Production is `https://maddu.frdyx.com`, on the Loopia
shared host, published with `./deploy.sh`.** A Cloudflare Pages workflow also exists in
`.github/workflows/deploy.yml`; it is dormant (see the end of this file) and nothing live
depends on it.

## The usual release

1. **Pick the framework release** to describe, normally the newest `v*` tag in `../maddu`
   (`git -C ../maddu fetch --tags` first, so a release cut on GitHub is visible locally).
2. **Regenerate and update by hand** what the generators don't cover: a new entry in BOTH
   `src/data/releases.ts` and the `RELEASES` array in `src/pages/changelog.astro`, a
   `src/data/search-index.ts` entry, and the hand-maintained badge in
   `public/welcome/index.html`.
3. **Build and check** (see the next section). Look at the changed pages in
   `npm run preview` (http://localhost:4321; paths have no trailing slash there).
4. **Commit, then deploy the build you checked:** `NOBUILD=1 ./deploy.sh`.
5. **Verify live** with `curl` on the pages you changed.

```bash
MADDU_TAG=v1.158.1 npm run build      # regenerate from the tag, check, build
npm run preview                       # look at it
NOBUILD=1 ./deploy.sh                 # ship exactly that dist/
```

## Framework source: always a release, never the working checkout

Three build steps read the Máddu framework: `scripts/gen-docs.mjs` (the `/docs/reference`
mirror and `framework-facts.json`), `scripts/gen-capabilities.mjs` (the `/capabilities/<verb>`
pages) and `scripts/check-event-names.mjs`. The generators publish what they read, and the
`../maddu` working checkout holds unreleased, untracked work, so they never read it
implicitly. Name the source explicitly:

| Variable | Meaning |
|---|---|
| `MADDU_TAG=v1.158.1` | Read that release tag from the framework repo's object store (`git ls-tree` + `git cat-file`) into a temp snapshot. Read-only for the repo: no checkout, no worktree, no index or ref change. `MADDU_GIT` overrides the repo path (default `../maddu`). |
| `MADDU_REPO=<dir>` | Read an existing release snapshot. If `<dir>` is inside a git work tree with any untracked or modified file under `docs/`, `bin/`, `commands/` or `version.json`, the generators refuse. |

Rules the scripts enforce:

- **Neither variable set:** `npm run docs`, `npm run capabilities` and `npm run sync` fail
  with a message saying what to set. Inside `npm run build` (CI has no framework repo) the
  generators keep the committed outputs and read nothing, and `check-event-names` checks
  against the committed `src/data/event-types.json`.
- **Both set:** refused.
- **`MADDU_TAG` must carry a matching `version.json`**, so the "view source" links, pinned to
  `blob/v<version>`, point at the file the page was built from.

Commit the generated outputs: `src/content/docs/`, `src/data/docs-manifest.json`,
`src/data/framework-facts.json`, `src/data/capabilities-detail.json`,
`src/data/event-types.json`, `public/docs-images/`.

To make a snapshot directory for other tools: `node scripts/maddu-source.mjs extract v1.158.1 [dir]`
prints the directory it wrote. `node scripts/maddu-source.mjs latest-tag` prints the newest
`v*` tag.

### Checks the build runs

- **`check-event-names`:** every spine event name shown anywhere on the site must exist in
  the framework's published event contract. An invented name fails the build.
- **The `/docs/features` and `/capabilities` page checks:** a link to a docs page that
  doesn't exist, or an area verb list that disagrees with the charter, fails the build.

A first build after the docs mirror is regenerated can print Astro `Duplicate id` warnings
from its content cache. They're stale cache entries; a second build is clean.

## Loopia: `./deploy.sh`

`./deploy.sh` builds and publishes to `maddu.frdyx.com`. Targets come from `deploy.env`
(non-secret values only): SSH host alias `loopia`, remote folder `maddu.frdyx.com`, web root
`maddu.frdyx.com/public_html`.

- **Upload:** `dist/` is streamed as a tarball into a fresh staging folder on the server,
  then swapped into the web root in one move, so stale files disappear and there's no
  half-uploaded state. Only `tar` and `ssh` are needed locally.
- **Auth:** SSH through the `loopia` host alias in `~/.ssh/config`. The key comes from your
  agent (Vakt, or `ssh-agent`); nothing secret lives in this repo. If the agent has to
  approve the key, the deploy waits for it.
- **Framework source:** by default it builds from the newest `v*` tag in `../maddu`,
  extracted read-only into a temp snapshot that is removed on exit. `MADDU_TAG=<tag>` pins
  a tag; `MADDU_REPO=<snapshot>` uses a snapshot you already have.

| Command | What it does |
|---|---|
| `./deploy.sh` | Build from the newest tag, then deploy |
| `NOBUILD=1 ./deploy.sh` | Deploy the existing `dist/` as it is (use this after you've checked a build) |
| `DRYRUN=1 ./deploy.sh` | Build, list what would upload, send nothing |
| `MADDU_TAG=v1.158.1 ./deploy.sh` | Build from a specific tag, then deploy |

### What Loopia does NOT do

`public/_headers` and `public/_redirects` are **Cloudflare Pages** formats. Loopia's server
ignores them, so on the live site today:

- none of the security headers in `_headers` are sent (no `X-Frame-Options`, no HSTS, no
  strict referrer or permissions policy);
- hashed bundles under `/_astro/` get no long-lived `Cache-Control`;
- the `_redirects` rules don't apply. The redirects that matter (for example
  `/compare/temporal`) are Astro redirects, built as small HTML pages, so they still work.

Serving those headers on Loopia would need an Apache `.htaccess` in `public/`. That isn't
set up yet; test it on a staging folder before the live web root.

### After a deploy

- [ ] The pages you changed return 200 with the new content (`curl -sL <url> | grep …`).
- [ ] `/changelog` lists the newest release; the homepage shows the current version.
- [ ] Fonts load from `/fonts/*` (no requests to `fonts.googleapis.com`).
- [ ] Mermaid diagrams render on `/docs/architecture` and `/threat-model`.

## Cloudflare Pages (dormant)

`.github/workflows/deploy.yml` builds every push and PR to `main`, and on a push to `main`
deploys `dist/` to a Cloudflare Pages project named `maddu-site` with
`cloudflare/wrangler-action@v3`. It needs `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` repository secrets. Its last run on `main` (July 2026) failed, and
no live domain points at it.

Because CI has no framework checkout, its build uses the committed generator outputs (see
"Neither variable set" above).

**Merging the site's working branch into `main` triggers this workflow.** That's harmless to
production, but expect a red run until the Cloudflare project and secrets exist. To revive
it: create the Pages project
(`npx wrangler pages project create maddu-site --production-branch=main`), add the two
secrets, and decide which host serves the domain. On Cloudflare, `_headers` and
`_redirects` do apply.
