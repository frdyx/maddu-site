# maddu-site

The site and docs for **Máddu**, live at **https://maddu.frdyx.com**: the local-first record
that verifies what your AI coding agents did, so no agent is the sole witness to its own work.

The framework lives in [`frdyx/maddu`](https://github.com/frdyx/maddu). This repo describes a
framework *release*: version, event contract, verbs, the mirrored docs and the changelog are
generated from a release tag, never from a working checkout.

Brand language comes from the Máddu cockpit: navy-noir surfaces, lime primary accent,
electric-blue secondary, burnt-orange brand glyph, IBM Plex throughout. Toned surfaces use a
top hairline plus a same-hue corner glow (`--m-tone`), never a coloured side stripe.

## Stack

- Astro, static output (no SSR)
- Vanilla CSS; brand tokens in `src/styles/tokens.css`, primitives in `src/styles/base.css`
- Mermaid.js rendered client-side, themed to the brand tokens
- No analytics, no third-party scripts, self-hosted fonts

## Develop

```bash
npm install
bash scripts/fetch-fonts.sh        # one-time: IBM Plex woff2 into public/fonts/
npm run dev                        # http://localhost:4321
MADDU_TAG=v1.158.1 npm run build   # regenerate from a framework release, check, build → dist/
npm run preview                    # serve dist/
```

A plain `npm run build` (no `MADDU_TAG` / `MADDU_REPO`) builds from the committed generated
files and reads no framework checkout; that's how CI builds.

## Where things live

| Path | What |
|---|---|
| `src/pages/index.astro` | Homepage |
| `src/pages/features/` | Feature pages (verification first), with a hub at `/features` |
| `src/pages/capabilities/[verb].astro` | One page per `maddu` verb, from `src/data/capabilities-detail.json` |
| `src/pages/docs/` | Hand-written docs pages; `/docs/reference/*` is the mirrored framework corpus in `src/content/docs/` |
| `src/pages/compare/` | Comparison pages, each claim with a dated source |
| `src/pages/threat-model.astro` | The framework's 15 attack scenarios, one card each |
| `src/data/stats.ts` | The single source for every number the site quotes |
| `src/data/releases.ts` + `src/pages/changelog.astro` | The two release lists (update both) |
| `scripts/gen-docs.mjs`, `scripts/gen-capabilities.mjs` | Generators: read a framework release, write the mirror and verb data |
| `scripts/check-event-names.mjs` | Fails the build if the site names a spine event the contract lacks |
| `scripts/maddu-source.mjs` | Resolves the framework release (`MADDU_TAG` / `MADDU_REPO`) for all three |

## Deploy

Production is the Loopia host, published with `./deploy.sh`. See [DEPLOY.md](DEPLOY.md) for
the release routine, the framework-source rules, and what Loopia does and doesn't serve.

## Copy rules

- Lead with verification. Máddu is tamper-*detecting* and cooperative: never "tamper-proof",
  "unbypassable", "unique" or "guaranteed".
- Numbers come from `src/data/stats.ts`; event names must exist in the published contract.
- No `ch` width cap on headings, leads or anything inside a card; cap only running prose in
  a wide column, with `min(…, 100%)`.
- Nothing from unreleased framework work.
