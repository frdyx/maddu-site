// check-event-names.mjs — fail the build when the site names a spine event
// the framework's published contract doesn't have.
//
// The site sells an independently checkable record, so every event name it
// shows must exist in docs/event-schema.json at the synced version.
//
// Source: with MADDU_REPO or MADDU_TAG set (see maddu-source.mjs), the event
// list is read from that release and saved to src/data/event-types.json.
// Without either (CI, a plain `npm run build`), the committed
// src/data/event-types.json is the list. The check never skips.
//
// Usage: MADDU_TAG=v1.158.0 node scripts/check-event-names.mjs   (exit 1 on unknown names)

import { readFileSync, readdirSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveMadduSource } from './maddu-source.mjs';

const siteRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LIST = join(siteRoot, 'src', 'data', 'event-types.json');

function findEnum(o) {
  if (o && typeof o === 'object') {
    if (Array.isArray(o.enum) && o.enum.length > 100) return o.enum;
    for (const k of Object.keys(o)) { const r = findEnum(o[k]); if (r) return r; }
  }
  return null;
}

let contract; // { version, types }
if (process.env.MADDU_REPO || process.env.MADDU_TAG) {
  const src = resolveMadduSource('check-event-names');
  const types = findEnum(JSON.parse(readFileSync(join(src.dir, 'docs', 'event-schema.json'), 'utf8')));
  if (!types) { console.error('check-event-names: no event enum in docs/event-schema.json'); process.exit(1); }
  contract = { version: src.version, types: [...types].sort() };
  writeFileSync(LIST, JSON.stringify(contract, null, 2) + '\n');
} else if (existsSync(LIST)) {
  contract = JSON.parse(readFileSync(LIST, 'utf8'));
} else {
  console.error(`check-event-names: no framework source and no ${relative(siteRoot, LIST)} (run once with MADDU_TAG=v<version>)`);
  process.exit(1);
}
const SPINE = new Set(contract.types);

// The embedded runtime (maddu/runtime, contract maddu.runtime.v1) has its own
// event vocabulary, separate from the dev spine. Names from docs/58.
const RUNTIME = /^(RUN_|MODEL_CALL_|CHECK_|OUTPUT_|ACTION_|APPROVAL_REQUESTED$|APPROVAL_DECIDED$|CONTEXT_|GATE_RESULT|POLICY_)/;

// Tokens that look like event names but aren't: env vars, constants, flags.
const NOT_EVENTS = /^(MADDU_|GH_|AZURE_|GCP_|ANTHROPIC_|OPENAI_|AWS_|GITHUB_|GITLAB_|SLACK_|GOOGLE_|STRIPE_|NODE_|GIT_|HTTP_|CLAUDE_|CODEX_|GEMINI_|NPM_|HF_|XDG_|APPDATA|LOCALAPPDATA|ACCEPTANCE_HONEST_LIMITS|MINIMIZE_LIMITS|GATE_PHASES|PWD|OLDPWD|PATH|HOME|USER|SHELL|TMP|TEMP|CI|TODO|README|CHANGELOG|LICENSE|FIXED_IN)/;

const ROOTS = ['src/components', 'src/pages', 'src/layouts', 'public/welcome'];
const files = [];
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(astro|ts|html|js|mjs)$/.test(n) && !/changelog\.astro$/.test(n)) files.push(p);
  }
};
for (const r of ROOTS) if (existsSync(join(siteRoot, r))) walk(join(siteRoot, r));

// Code identifiers (const VERBS_TOTAL, import { DOCTOR_GATES }) are not event names.
const CODE_IDS = new Set();
const declWalk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) declWalk(p);
    else if (/\.(astro|ts|js|mjs)$/.test(n)) {
      const src = readFileSync(p, 'utf8');
      for (const m of src.matchAll(/\b(?:const|let|var|function)\s+([A-Z][A-Z0-9_]+)\b/g)) CODE_IDS.add(m[1]);
      for (const m of src.matchAll(/import\s*\{([^}]*)\}/g)) m[1].split(',').forEach((s) => CODE_IDS.add(s.trim().split(/\s+as\s+/).pop()));
    }
  }
};
declWalk(join(siteRoot, 'src'));
// Deliberate, labelled fiction: the 404 page's joke event.
const FICTION = new Set(['ROUTE_NOT_FOUND']);

const bad = new Map();
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/\b[A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+\b/g)) {
      const name = m[0];
      if (SPINE.has(name) || RUNTIME.test(name) || NOT_EVENTS.test(name) || CODE_IDS.has(name) || FICTION.has(name)) continue;
      if (/_\*$|\*$/.test(line.slice(m.index, m.index + name.length + 2))) continue; // family wildcards like FLEET_*
      const key = name;
      if (!bad.has(key)) bad.set(key, []);
      bad.get(key).push(`${relative(siteRoot, f).replace(/\\/g, '/')}:${i + 1}`);
    }
  });
}

if (bad.size) {
  console.error(`check-event-names: ${bad.size} name(s) not in the v${contract.version} event contract:`);
  for (const [n, at] of [...bad].sort()) console.error(`  ${n}  ${at.slice(0, 4).join(', ')}${at.length > 4 ? ` (+${at.length - 4})` : ''}`);
  process.exit(1);
}
console.log(`check-event-names: ok (${SPINE.size} contract types; ${files.length} files)`);
