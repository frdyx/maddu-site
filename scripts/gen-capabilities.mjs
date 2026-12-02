// gen-capabilities.mjs — compose the per-verb entity pages' data from the
// framework's canonical sources. Mirrors `maddu audit capability-docs`: the
// verb set comes from docs/capability-docs.json (the audited map), domain +
// purpose from docs/charter.md, the CLI surface from docs/03-cli-reference.md,
// and the subcommand truth and "since" versions from the code itself
// (commands/<verb>.mjs and the help roster in bin/maddu.mjs). One-line
// summaries come from the CLI intro or the help roster, with a short,
// hand-checked SUMMARY_OVERRIDE list below. The verb count is never typed
// here: it is whatever capability-docs.json lists at the synced tag.
//
// Two site-side correction maps live below, each documented in place:
// SUMMARY_OVERRIDE (summaries no source states as a sentence) and RELATED_DOCS
// (verbs whose capability-docs.json doc is not where the verb is covered).
// Neither edits the framework's files; capability-docs.json stays as shipped.
//
// Output: src/data/capabilities-detail.json (committed). The source is always
// named explicitly (scripts/maddu-source.mjs) — the framework's working
// checkout is never read, because it holds unreleased, untracked work.
//
//   Usage:  MADDU_TAG=v1.158.0 node scripts/gen-capabilities.mjs
//           MADDU_REPO=<release snapshot dir> node scripts/gen-capabilities.mjs

import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';
import { resolveMadduSource } from './maddu-source.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const siteRoot = resolve(here, '..');
const SOURCE = resolveMadduSource('gen-capabilities');
if (SOURCE.skip) process.exit(0);
const MADDU = SOURCE.dir;
const OUT = join(siteRoot, 'src', 'data', 'capabilities-detail.json');

// Where the deep-dive docs are published: the framework repo on GitHub, pinned
// to the release this data was generated from, so a link shows what the page
// describes instead of wherever main has moved on to.
const DOCS_BASE_URL = `https://github.com/frdyx/maddu/blob/v${SOURCE.version}`;

const CHARTER = join(MADDU, 'docs', 'charter.md');
const CLI = join(MADDU, 'docs', '03-cli-reference.md');
const CAPDOCS = join(MADDU, 'docs', 'capability-docs.json');
const ROSTER = join(MADDU, 'bin', 'maddu.mjs');
const COMMANDS_DIR = join(MADDU, 'commands');

const missing = [CHARTER, CLI, CAPDOCS, ROSTER].filter((p) => !existsSync(p));
if (missing.length) {
  console.error(`[gen-capabilities] framework source ${SOURCE.label} is missing:\n  - ${missing.join('\n  - ')}`);
  process.exit(1);
}
console.log(`[gen-capabilities] reading framework v${SOURCE.version} from ${SOURCE.label}`);

// Stable map from charter domain title → the area id used in capabilities.astro
// (for cross-linking back to the right card).
const DOMAIN_ID = {
  'Orchestration core': 'orchestration',
  'Planning & autonomy': 'planning',
  'Quality & review': 'quality',
  'Default tools': 'tools',
  'Supply-chain & trust': 'trust',
  'Memory & accounting': 'memory',
  'Discovery & observability': 'discovery',
  'Lifecycle & plumbing': 'lifecycle',
};

// Summaries the sources can't produce as a sentence: the roster line is only a
// subcommand list and the CLI intro is missing or a fragment. Hand-checked
// against the code at the synced tag; each names where. A verb belongs here
// only when every generated candidate is wrong.
const SUMMARY_OVERRIDE = {
  // commands/audit.mjs SUBCOMMANDS; the roster line is a bare check list.
  audit: "Self-audit of the framework's own coherence: runs every check, or one by name (events, commands, cockpit, docs, charter, invariants, acceptance and more).",
  // commands/events.mjs header: `list` reads the spine, `tail` long-polls the bridge.
  events: 'List or tail spine events.',
  // commands/plan.mjs: new, list, show, add-phase, complete-phase, block-phase, revise, complete, cancel, kanban.
  plan: 'Multi-phase plans with a kanban view: create a plan, then add, complete, block or revise its phases until you complete or cancel it.',
  // commands/coordinator.mjs header: `maddu coordinator <plan-id> [--runtime <name>] [--dry-run]`.
  coordinator: "Runtime-agnostic driver that works through a plan's phases, one runtime run per phase.",
  // commands/plugin.mjs: list, info, enable, disable (+ --trust).
  plugin: 'List, inspect, enable and disable plugins: capabilities that ship outside the core.',
  // commands/session.mjs: register, start, heartbeat, close, active, list, tree, sweep.
  session: 'Register, start, heartbeat and close agent sessions; list them, show the active one or the session tree, and sweep stale ones.',
};

// "Read in depth" corrections. docs/capability-docs.json maps each verb to ONE
// doc, and the framework's copy stays exactly as shipped. Where that doc is not
// where the verb is actually covered, the verb page shows this list instead
// (the framework's own pick is still recorded as `deepDive`). Each entry was
// checked against the doc at the synced tag; `hash` is the mirrored heading's
// anchor. A verb belongs here only when its mapped doc is the wrong place to
// read about it — keep the list small.
const RELATED_DOCS = {
  // capability-docs.json: spine → 15-architecture.md, which places the spine
  // in the system but covers none of the subcommands below.
  spine: [
    { file: '03-cli-reference.md', hash: 'maddu-spine', note: 'Every spine subcommand: verify, show, anchor, acknowledge, identity, sync, import, oversight.' },
    { file: '54-spine-anchor.md', note: 'spine anchor: stamp a spine receipt into Bitcoin through OpenTimestamps, so the evidence sits outside the agent’s authority.' },
    { file: '55-verify-replay.md', note: 'spine verify --replay: clone the repo at a commit and re-run the verification it declares, then record the outcome.' },
    { file: '49-team-sync.md', note: 'spine sync: share the spine through the repo’s own git remote, with per-author partitions and a secret gate before every push.' },
    { file: '52-oversight.md', note: 'spine oversight: a plain-language readout of what an agent was fed or withheld, and whether the record is intact.' },
    { file: '15-architecture.md', note: 'Where the spine sits in the system, and how verify tells a torn final line from interior corruption.' },
  ],
  // capability-docs.json: import → 27-transcript-import.md, which documents
  // `maddu usage import` (token backfill). `maddu import` is the safe import
  // gateway: submit / scan / list / rejections (commands/import.mjs).
  import: [
    { file: '12-auth-and-imports.md', hash: 'the-import-gateway', note: 'The import gateway: submit, scan (dry run), list and rejections. A payload is refused whole when any secret-shaped value is found.' },
    { file: '03-cli-reference.md', hash: 'maddu-import', note: 'The CLI surface for maddu import.' },
  ],
};

// Arguments for subcommands whose module states its usage only in a printHelp
// string or an error message, not in a parseable `// maddu <verb> <sub>` line.
// Copied from that text at the synced tag; each names where.
const USAGE_HINT = {
  // commands/fleet.mjs fleetUpgrade(): "choose a mode" usage error.
  fleet: { upgrade: { args: '--plan | --apply (--only <repo> | --all)', desc: 'preview, then deliver upgrades to repos that are behind' } },
  // commands/mcp.mjs header: "Máddu AS a read-only MCP stdio server: memory_search, recall_packet, …".
  mcp: { serve: { desc: 'Máddu as a read-only MCP stdio server' } },
  // commands/plugin.mjs printHelp(): `maddu plugin <list|info|enable|disable> [name] [--trust] [--json]`.
  plugin: {
    list: { args: '[--json]' },
    info: { args: '<name> [--json]' },
    enable: { args: '<name> [--trust]' },
    disable: { args: '<name>' },
  },
};

// Subcommands a module dispatches that are plumbing, not operator surface.
const INTERNAL_SUBCOMMANDS = {
  hooks: ['fire'], // the entrypoint the installed Claude Code hooks call
};

const flattenMd = (s) =>
  s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // [txt](url) → txt
   .replace(/\*\*([^*]+)\*\*/g, '$1')       // **bold** → bold
   .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1$2') // *em* / *(v1.2.0)* → plain
   .replace(/`/g, '')                        // inline code ticks
   .replace(/\s+/g, ' ')
   .trim();
const words = (s) => (s ? s.split(/\s+/).filter((w) => /[A-Za-z]/.test(w)).length : 0);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ── 1. charter.md → domain + purpose + per-verb tagline ──────────────────
const charterMd = readFileSync(CHARTER, 'utf8');
const charterByVerb = {};
for (const line of charterMd.split(/\r?\n/)) {
  if (!line.startsWith('|')) continue;
  const cells = line.split('|').map((c) => c.trim());
  cells.shift(); // leading ''
  if (cells.length && cells[cells.length - 1] === '') cells.pop(); // trailing ''
  if (cells.length < 3) continue;
  const domain = cells[0];
  const verbsCell = cells[1];
  const purposeRaw = cells.slice(2).join(' | ');
  if (!DOMAIN_ID[domain]) continue; // header / separator / unknown domain
  const verbs = [...verbsCell.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
  if (!verbs.length) continue;
  const verbSet = new Set(verbs);
  const tokens = [...purposeRaw.matchAll(/`([^`]+)`/g)];
  for (const v of verbs) {
    charterByVerb[v] = {
      domain,
      domainId: DOMAIN_ID[domain],
      domainPurpose: flattenMd(purposeRaw),
      tagline: taglineFor(purposeRaw, tokens, verbSet, v),
    };
  }
}

// Best-effort per-verb clause from the domain purpose: the text from this verb's
// backtick mention up to the next *verb* mention. Often a fragment, so it is
// the last summary candidate, after the CLI intro and the help roster.
function taglineFor(purposeRaw, tokens, verbSet, verb) {
  const i = tokens.findIndex((t) => t[1] === verb);
  if (i < 0) return null; // listed but not elaborated inline
  const start = tokens[i].index + tokens[i][0].length;
  let end = purposeRaw.length;
  for (let j = i + 1; j < tokens.length; j++) {
    if (verbSet.has(tokens[j][1])) { end = tokens[j].index; break; }
  }
  let frag = flattenMd(purposeRaw.slice(start, end))
    .replace(/^['’]s\s+/, '')
    .replace(/^[\s,;:.—-]+/, '')
    .replace(/^(is|are)\s+(the\s+)?/i, '')
    .replace(/^(and|the)\s+/i, '')
    .replace(/[\s,;]+$/, '');
  if (frag.length > 200) frag = frag.slice(0, 200).replace(/\s\S*$/, '') + '…';
  return frag || null;
}

/** A charter fragment that can stand as a summary: 4+ words, balanced
 *  parentheses, no leading punctuation, doesn't stop on a connective. */
function usableTagline(t) {
  if (!t || words(t) < 4) return false;
  if ((t.match(/\(/g) || []).length !== (t.match(/\)/g) || []).length) return false;
  if (/^[(,;:]/.test(t)) return false;
  if (/\b(and|or|a|an|the|of|to|for|with|across)$/i.test(t.replace(/[.…]+$/, ''))) return false;
  return true;
}

// ── 1b. bin/maddu.mjs → the help roster (one line per verb) ───────────────
const rosterByVerb = {};
{
  const src = readFileSync(ROSTER, 'utf8');
  const m = src.match(/\nCommands:\r?\n([\s\S]*?)\r?\n\s*\r?\nFlags:/);
  if (!m) {
    console.error('[gen-capabilities] could not find the "Commands:" roster in bin/maddu.mjs');
    process.exit(1);
  }
  for (const line of m[1].split(/\r?\n/)) {
    const r = line.match(/^ {2}([a-z][a-z-]*)\s{2,}(.+)$/);
    if (r) rosterByVerb[r[1]] = r[2].trim();
  }
}

/** First release a roster line names: "(v1.9.0; scan v1.87.0)" → v1.9.0. */
function rosterSince(raw) {
  const m = raw?.match(/\(v(\d+(?:\.\d+)*)/);
  return m ? `v${m[1]}` : null;
}

/** The roster line's prose, minus its subcommand list, flags and version tags. */
function rosterSentence(raw) {
  if (!raw) return null;
  let s = ' ' + raw + ' ';
  s = s.replace(/"<[^>]*>"/g, ' ')                         // "<markdown>"
       .replace(/<[^>]*>/g, ' ')                           // <plan-id>, <add|list|…>
       .replace(/\[[^\]]*\]/g, ' ')                        // [--json]
       .replace(/\((?=[^)]*(?:\bv\d|Phase))[^)]*\)/g, ' ') // (v1.1.0), (Phase A1)
       .replace(/\((?:Multi-workspace|EXP|SLM)[^)]*\)/g, ' ')
       .replace(/\bSubcommands:\s*[^.]*\./g, ' ')          // "Subcommands: a | b."
       .replace(/:?\s*maddu [a-z-]+[^.]*/g, ' ')           // inline usage
       .replace(/:?\s*\S+(?:\s+\|\s+\S+)+\.?/g, '.')       // bare "a | b | c" lists (not --profile quick|full)
       .replace(/"[^"]*…[^"]*"/g, ' ');
  s = s.replace(/\s+/g, ' ')
       .replace(/\s+([.,;:])/g, '$1')
       .replace(/([.;:])[.;:]+/g, '$1')
       .replace(/^[\s.,;:]+/, '')
       .replace(/[\s,;:]+$/, '')
       .trim();
  if (!s) return null;
  if (!/[.!?]$/.test(s)) s += '.';
  return s;
}

// ── 2. 03-cli-reference.md → per-verb sections (fence-aware, merged) ─────
// A verb is documented under `## \`maddu <verb>\`` and, since v1.2.0, also
// under h3s in release-grouped sections (`### \`maddu mcp approve\``,
// `### \`maddu memory\` — supersession`). Every section for a verb is kept, in
// document order. A line inside a code fence is never a heading: fences carry
// `#   (…alias…)` shell comments that look like one.
const cliMd = readFileSync(CLI, 'utf8');
const sectionsByVerb = {};
{
  let cur = null;
  let inFence = false;
  for (const l of cliMd.split(/\r?\n/)) {
    if (l.trim().startsWith('```')) {
      inFence = !inFence;
      if (cur) cur.body.push(l);
      continue;
    }
    if (inFence) { if (cur) cur.body.push(l); continue; }
    const h = l.match(/^#{2,3}\s+`maddu ([a-z-]+)([^`]*)`(.*)$/);
    if (h) {
      cur = { verb: h[1], rest: h[2].trim(), tail: h[3] || '', body: [] };
      (sectionsByVerb[cur.verb] ||= []).push(cur);
    } else if (/^#{1,3}\s+\S/.test(l)) {
      cur = null; // a new header at any level ends the current verb section
    } else if (cur) {
      cur.body.push(l);
    }
  }
}

/** Split a section body into intro prose, fenced blocks and trailing notes. */
function parseSection(sec) {
  const blocks = [];
  const intro = [];
  const notes = [];
  let inFence = false;
  let seenBlock = false;
  let buf = [];
  for (const l of sec.body) {
    if (l.trim().startsWith('```')) {
      if (inFence) { blocks.push(buf.join('\n').replace(/^\n+|\s+$/g, '')); buf = []; inFence = false; seenBlock = true; }
      else inFence = true;
      continue;
    }
    if (inFence) buf.push(l);
    else if (l.trim()) (seenBlock ? notes : intro).push(l.trim());
  }
  // Primary = the verb's own heading (`maddu lane`, `maddu trust <verb>`), not a
  // flag or subcommand heading (`maddu orient --curate`) or a qualified one
  // (`maddu memory` — supersession). Only a primary heading dates the verb.
  const qualified = /^\s*[—–-]\s*\S/.test(sec.tail);
  const primary = /^(<[^>]+>)?$/.test(sec.rest) && !qualified;
  const version = (sec.tail.match(/v\d+(?:\.\d+)*/) || [null])[0];
  const command = `maddu ${sec.verb}${sec.rest ? ' ' + sec.rest : ''}`;
  const qualifier = qualified
    ? flattenMd(sec.tail.replace(/\*\([^)]*\)\*/g, '')).replace(/^[—–-]\s*/, '').trim()
    : flattenMd(sec.tail.replace(/\*\([^)]*\)\*/g, '')) || null; // "and `maddu skill trust <id>`"
  return {
    primary,
    heading: primary ? null : (qualifier ? `${command} ${qualified ? '— ' : ''}${qualifier}` : command),
    since: version,
    intro: flattenMd(intro.join(' ')) || null,
    blocks: blocks.filter(Boolean),
    notes: flattenMd(notes.join(' ')).replace(/\*?\(v[\d.]+[^)]*\)\*?\.?\s*$/, '').trim() || null,
  };
}

// ── 2b. harvest per-verb commands from every code fence ──────────────────
// The release-grouped sections ("## v1.1.0 commands") document several verbs
// inside one shared code block under a heading that names no verb. Walking the
// fences and bucketing each `$ maddu <verb> …` line by its verb recovers a CLI
// surface for them. A line ending in `\` continues onto the next, kept with it.
function harvestFences(md) {
  const cmds = {};   // verb → command lines, in document order
  const notes = {};  // verb → trailing `# …` comment on its first line
  let inFence = false;
  let pending = [];     // a comment run that heads the *next* command
  let lastVerb = null;  // set while comment/continuation lines still trail a command
  let cont = false;     // the previous kept line ended in a backslash
  for (const l of md.split(/\r?\n/)) {
    const t = l.trim();
    if (t.startsWith('```')) { inFence = !inFence; pending = []; lastVerb = null; cont = false; continue; }
    if (!inFence) continue;
    if (cont && lastVerb && t) {
      cmds[lastVerb].push(l);
      cont = /\\$/.test(t);
      continue;
    }
    cont = false;
    if (!t) { pending = []; lastVerb = null; continue; }

    const m = t.match(/^\$?\s*maddu\s+([a-z-]+)\b/);
    if (m) {
      const verb = m[1];
      (cmds[verb] ||= []).push(...pending, l);
      pending = [];
      lastVerb = verb;
      cont = /\\$/.test(t);
      const trailing = t.match(/\s#\s*(.+)$/);
      if (trailing && !notes[verb]) notes[verb] = trailing[1].trim();
    } else if (t.startsWith('#')) {
      // A comment run touching the command above continues it; one that
      // follows a blank line is a caption for the commands below.
      if (lastVerb) cmds[lastVerb].push(l);
      else pending.push(l);
    } else {
      pending = [];
      lastVerb = null;
    }
  }
  return { cmds, notes };
}

const { cmds: harvested, notes: harvestedNote } = harvestFences(cliMd);

// ── 2c. corpus-wide fallback ─────────────────────────────────────────────
// Some verbs (ci, fleet, blueprint, …) are only shown running inside their own
// deep-dive doc, never in the CLI reference.
const corpusHarvest = {}; // filename → { cmds, notes }
for (const name of readdirSync(join(MADDU, 'docs'))) {
  if (!name.endsWith('.md') || name === '03-cli-reference.md') continue;
  corpusHarvest[name] = harvestFences(readFileSync(join(MADDU, 'docs', name), 'utf8'));
}

/** Best corpus source for a verb: its own deep-dive doc, else the doc that shows it most. */
function corpusFallback(verb, docFile) {
  const ranked = Object.entries(corpusHarvest)
    .filter(([, h]) => h.cmds[verb]?.length)
    .sort(([a, ha], [b, hb]) => {
      if (a === docFile) return -1;
      if (b === docFile) return 1;
      return hb.cmds[verb].length - ha.cmds[verb].length;
    });
  if (!ranked.length) return null;
  const [file, h] = ranked[0];
  return { file, lines: h.cmds[verb], note: h.notes[verb] ?? null };
}

// ── 2d. commands/<verb>.mjs → the subcommands the code really dispatches ──
// The docs lag the code (memory recall, mcp serve and runtime doctor shipped
// without a CLI-reference line). The module is the truth: find the variable
// bound to the first positional argument in the default export and collect
// every literal it is compared with, the `case`s of a switch on it, and a
// `SUBCOMMANDS` / `SUB` set literal.
function moduleSurface(verb) {
  const p = join(COMMANDS_DIR, `${verb}.mjs`);
  if (!existsSync(p)) return null;
  const src = readFileSync(p, 'utf8');
  const start = src.search(/export\s+default\s+(?:async\s+)?function/);
  const body = start >= 0 ? src.slice(start) : src;
  const subs = new Set();
  const bind = body.match(/(?:const|let)\s+(\w+)\s*=\s*((?:argv|args|positional)\[0\][^;\n]*)/);
  let bare = !bind; // no positional dispatch at all → the verb runs bare
  if (bind) {
    const v = escapeRe(bind[1]);
    const dflt = bind[2].match(/(?:\|\||:)\s*'([a-z][a-z0-9-]*)'\s*$/);
    if (dflt) { subs.add(dflt[1]); bare = true; }
    for (const m of body.matchAll(new RegExp(`\\b${v}\\s*===\\s*'([a-z][a-z0-9-]*)'`, 'g'))) subs.add(m[1]);
    // `!sub || sub === 'list'` / `sub === 'verbs' || !sub` → runs bare.
    if (new RegExp(`!${v}\\s*\\|\\|\\s*${v}\\s*===|${v}\\s*===\\s*'[^']+'\\s*\\|\\|\\s*!${v}\\b`).test(body)) bare = true;
    for (const sw of body.matchAll(new RegExp(`switch\\s*\\(\\s*${v}\\s*\\)\\s*\\{`, 'g'))) {
      let depth = 1;
      let i = sw.index + sw[0].length;
      const from = i;
      while (i < body.length && depth > 0) {
        if (body[i] === '{') depth++;
        else if (body[i] === '}') depth--;
        i++;
      }
      for (const c of body.slice(from, i).matchAll(/case\s+'([a-z][a-z0-9-]*)'\s*:/g)) subs.add(c[1]);
    }
  }
  // Aliases: in `sub === 'detect' || sub === 'status' || sub === 'list'`, the
  // names never compared again on their own all run the same code; a name
  // compared again (`const approve = sub === 'approve'`) behaves differently,
  // so it is nobody's alias and nobody is its alias.
  const aliasOf = {};
  if (bind) {
    const v = escapeRe(bind[1]);
    const cmp = `${v}\\s*===\\s*'[a-z][a-z0-9-]*'`;
    const uses = {};
    for (const m of body.matchAll(new RegExp(`\\b${v}\\s*===\\s*'([a-z][a-z0-9-]*)'`, 'g'))) uses[m[1]] = (uses[m[1]] ?? 0) + 1;
    for (const g of body.matchAll(new RegExp(`\\b${cmp}(?:\\s*\\|\\|\\s*${cmp})+`, 'g'))) {
      const same = [...g[0].matchAll(/'([a-z][a-z0-9-]*)'/g)].map((x) => x[1]).filter((n) => uses[n] === 1);
      for (const n of same.slice(1)) if (!aliasOf[n]) aliasOf[n] = same[0];
    }
  }
  for (const m of body.matchAll(/(?:argv|positional)\[0\]\s*===\s*'([a-z][a-z0-9-]*)'/g)) subs.add(m[1]);
  const set = src.match(/const\s+SUB(?:COMMANDS)?\s*=\s*new Set\(\[([^\]]*)\]\)/);
  if (set) for (const m of set[1].matchAll(/'([a-z][a-z0-9-]*)'/g)) subs.add(m[1]);
  for (const s of INTERNAL_SUBCOMMANDS[verb] ?? []) subs.delete(s);

  // Usage lines the module documents for itself, e.g.
  //   //   maddu wiki page <name>           print one page
  //   //   maddu spine verify [--json]      # walk every segment, …
  //   //   maddu mcp install <template> [--name <override>]  (v1.1.0)
  // A description that wraps continues on deeper-indented comment lines.
  const usage = {};
  const lines = src.split(/\r?\n/);
  const head = new RegExp(`^//\\s+maddu ${escapeRe(verb)} ([a-z][a-z0-9-]*)\\b(.*)$`);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(head);
    if (!m || usage[m[1]]) continue;
    let tail = m[2];
    for (let j = i + 1; j < lines.length; j++) {
      const c = lines[j].match(/^\/\/\s{6,}(?!maddu\b)(\S.*)$/);
      if (!c) break;
      tail += ' ' + c[1].replace(/^#\s*/, '');
    }
    usage[m[1]] = parseUsageTail(tail);
  }
  for (const [sub, hint] of Object.entries(USAGE_HINT[verb] ?? {})) usage[sub] = { ...usage[sub], ...hint };
  return { subs: [...subs], bare, usage, aliasOf };
}

/** Split what follows `maddu <verb> <sub>` in a usage comment into arguments
 *  and a one-line description. A description that wraps onto the next comment
 *  line (unbalanced parens, trailing comma) is dropped rather than cut. */
function parseUsageTail(tail) {
  let rest = tail;
  let desc = null;
  const hash = rest.match(/\s#\s*(.*)$/);
  if (hash) { desc = hash[1].trim(); rest = rest.slice(0, hash.index); }
  const segs = rest.split(/\s{2,}/);
  const args = [segs.shift().trim()].filter(Boolean);
  for (const seg of segs.map((x) => x.trim()).filter(Boolean)) {
    if (/^[[<"|-]/.test(seg)) { args.push(seg); continue; }
    if (/^\(/.test(seg)) {
      if (!desc && !/\bv\d/.test(seg)) desc = seg.replace(/^\(|\)$/g, '');
      break;
    }
    if (!desc) desc = seg.replace(/^[—–]\s*/, '');
    break;
  }
  const complete = (s) => s
    && (s.match(/\(/g) || []).length === (s.match(/\)/g) || []).length
    && !/[,(—→-]\s*$/.test(s)
    && !/\b(the|a|an|of|from|to|and|or|with|for|incl|by|on|in)$/i.test(s);
  return {
    args: args.join(' ').replace(/\s+/g, ' ').trim(),
    desc: complete(desc) ? desc.replace(/\s*\(v\d[^)]*\)/g, '').trim() || null : null,
  };
}

/** Does a shown command line or section heading carry `maddu <verb> <sub>`?
 *  Only the subcommand position counts, or a `<a|b|c>` alternation there. */
function shows(texts, verb, sub) {
  const v = escapeRe(verb);
  const s = escapeRe(sub);
  const direct = new RegExp(`(^|[\\s$])maddu ${v} ${s}(?=[\\s\`"|\\]]|$)`, 'm');
  const alt = new RegExp(`maddu ${v} <[^>]*\\b${s}\\b[^>]*>`);
  return texts.some((t) => direct.test(t) || alt.test(t));
}

// ── 3. capability-docs.json → deep-dive link (the audited verb set) ───────
const capDocs = JSON.parse(readFileSync(CAPDOCS, 'utf8'));
const verbKeys = Object.keys(capDocs.verbs).sort();

// First sentence of a prose blob — used to turn the CLI intro into a tight lead.
function firstSentence(s) {
  if (!s) return null;
  const m = s.match(/^(.*?[.!?])(\s|$)/);
  let out = (m ? m[1] : s).trim();
  out = out.replace(/\s*See\s+\d[\w.-]+\.md\.?$/i, '').trim(); // drop a trailing "See NN-foo.md"
  return out || null;
}

// ── compose + drift checks (mirror `maddu audit capability-docs`) ────────
const warnings = [];
const mirrorBySourceFile = new Map();
const mirrorTitleBySourceFile = new Map();
const manifestPath = join(siteRoot, 'src', 'data', 'docs-manifest.json');
if (existsSync(manifestPath)) {
  const m = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const g of m.groups) for (const item of g.items) {
    mirrorBySourceFile.set(item.sourceFile, item.url);
    mirrorTitleBySourceFile.set(item.sourceFile, item.title);
  }
  // capability-docs.json can point at a pointer stub (`doctor` → 06-hard-rules.md).
  // The mirror folded those into their canonical page — follow the same aliases.
  for (const [from, to] of Object.entries(m.aliases ?? {})) {
    const seen = new Set();
    let target = to;
    while (m.aliases?.[target] && !seen.has(target)) { seen.add(target); target = m.aliases[target]; }
    if (mirrorBySourceFile.has(target)) mirrorBySourceFile.set(from, mirrorBySourceFile.get(target));
  }
} else {
  warnings.push('docs-manifest.json missing — deep-dive links fall back to GitHub (run gen-docs first)');
}

const verbs = verbKeys.map((verb) => {
  const ch = charterByVerb[verb] || null;
  if (!ch) warnings.push(`charter has no domain row for "${verb}"`);
  const roster = rosterByVerb[verb] ?? null;
  if (!roster) warnings.push(`help roster in bin/maddu.mjs has no line for "${verb}"`);
  const docFile = capDocs.verbs[verb];
  const deepDive = docFile
    ? {
        file: docFile,
        url: mirrorBySourceFile.get(docFile) ?? `${DOCS_BASE_URL}/${capDocs.docsDir}/${docFile}`,
        onSite: mirrorBySourceFile.has(docFile),
        sourceUrl: `${DOCS_BASE_URL}/${capDocs.docsDir}/${docFile}`,
      }
    : null;

  // Site-side "Read in depth" correction (RELATED_DOCS above). A listed doc
  // that the snapshot doesn't have is a stale override: drop it and say so.
  const related = (RELATED_DOCS[verb] ?? []).flatMap(({ file, hash, note }) => {
    if (!existsSync(join(MADDU, capDocs.docsDir, file))) {
      warnings.push(`RELATED_DOCS.${verb}: docs/${file} is not in the source — entry dropped`);
      return [];
    }
    const anchor = hash ? `#${hash}` : '';
    const onSite = mirrorBySourceFile.has(file);
    return [{
      file,
      title: mirrorTitleBySourceFile.get(file) ?? file,
      url: onSite ? `${mirrorBySourceFile.get(file)}${anchor}` : `${DOCS_BASE_URL}/${capDocs.docsDir}/${file}${anchor}`,
      onSite,
      sourceUrl: `${DOCS_BASE_URL}/${capDocs.docsDir}/${file}`,
      note,
    }];
  });

  // Every CLI-reference section for this verb, in document order.
  const sections = (sectionsByVerb[verb] ?? []).map(parseSection);
  const primary = sections.find((s) => s.primary) ?? null;

  // When no section shows a command block, fall back to the release-grouped
  // fences in the CLI reference, then to the rest of the corpus.
  let fallback = null;
  if (!sections.some((s) => s.blocks.length)) {
    if (harvested[verb]?.length) {
      fallback = { source: 'docs/03-cli-reference.md', blocks: [harvested[verb].join('\n')], note: harvestedNote[verb] ?? null };
    } else {
      const fb = corpusFallback(verb, docFile);
      if (fb) fallback = { source: `docs/${fb.file}`, blocks: [fb.lines.join('\n')], note: fb.note };
    }
  }

  // Subcommands the code dispatches that nothing above shows.
  const mod = moduleSurface(verb);
  if (!mod) warnings.push(`no commands/${verb}.mjs in the source`);
  const shownTexts = [
    ...sections.flatMap((s) => [...s.blocks, s.heading ?? '']),
    ...(fallback?.blocks ?? []),
  ].filter((t) => t.trim());
  const moreLines = [];
  let fromRoster = false;
  if (mod) {
    // Lead with the bare form when the code runs one and nothing above shows
    // it, carrying the help roster's own flags (`maddu fleet [--json]`). When
    // no doc shows the verb at all, the roster's inline usage wins.
    const inline = roster?.match(new RegExp(`maddu ${escapeRe(verb)}\\b[^.]*`));
    // Only the verb-level flags: a run of [--…] groups closing the line, not
    // one attached to a subcommand mid-list (`sync [--from-claude-memory]`).
    const tailFlags = roster?.match(/(?:^|[.:]\s+)((?:\[--[^\]]*\]\s*)+)(?:\([^)]*\)\s*)?$/);
    const flags = tailFlags ? tailFlags[1].trim().replace(/\s+/g, ' ') : '';
    const bareShown = shownTexts.some((t) =>
      new RegExp(`(^|[\\s$])maddu ${escapeRe(verb)}(?=\\s*$|\\s+[[<#])`, 'm').test(t));
    if (!shownTexts.length && inline) { moreLines.push(inline[0].trim()); fromRoster = true; }
    else if (mod.bare && !bareShown && (flags || (!shownTexts.length && !mod.subs.length))) {
      moreLines.push(`maddu ${verb}${flags ? ' ' + flags : ''}`);
      fromRoster = fromRoster || !!flags;
    }
  }
  for (const s of (mod?.subs ?? []).filter((x) => !shows(shownTexts, verb, x))) {
    const u = mod.usage[s];
    const cmd = `maddu ${verb} ${s}${u?.args ? ' ' + u.args : ''}`;
    const desc = u?.desc ?? (mod.aliasOf[s] ? `same as ${mod.aliasOf[s]}` : null);
    moreLines.push(desc ? `${cmd}\u0000${desc}` : cmd);
  }
  // Align trailing comments so the block reads like the CLI reference's own.
  const width = Math.max(0, ...moreLines.map((l) => l.split('\u0000')[0].length));
  const more = moreLines.length
    ? {
        source: fromRoster ? `bin/maddu.mjs and commands/${verb}.mjs` : `commands/${verb}.mjs`,
        lines: moreLines.map((l) => {
          const [c, d] = l.split('\u0000');
          return d ? `${c.padEnd(width)}   # ${d}` : c;
        }),
      }
    : null;

  const cliBlocks = [
    ...(fallback?.blocks ?? []),
    ...sections.flatMap((s) => s.blocks),
    ...(more ? [more.lines.join('\n')] : []),
  ];
  if (!cliBlocks.length) warnings.push(`no CLI surface found anywhere for "${verb}"`);

  // Summary: hand-checked override, then the verb's own CLI intro, then its
  // help-roster line, then a charter fragment that reads as a sentence. The
  // roster line (one per verb, written for this purpose) beats any charter
  // fragment, and beats an intro sentence too long to be a lede (> 30 words).
  const rosterLine = rosterSentence(roster);
  const rosterOk = rosterLine && words(rosterLine) >= 3 ? rosterLine : null;
  const intro = firstSentence(primary?.intro);
  const candidates = [
    SUMMARY_OVERRIDE[verb],
    intro && !(rosterOk && words(intro) > 30) ? intro : null,
    rosterOk,
    ch?.tagline && usableTagline(ch.tagline) ? ch.tagline : null,
  ];
  let rawSummary = candidates.find(Boolean) ?? null;
  if (!rawSummary) warnings.push(`no summary for "${verb}" — add a SUMMARY_OVERRIDE entry`);
  if (rawSummary && !/[.!?…]$/.test(rawSummary)) rawSummary += '.';
  const summary = rawSummary ? rawSummary.charAt(0).toUpperCase() + rawSummary.slice(1) : null;

  // "Since": only from the verb's own heading or its help-roster line — never
  // from body text, which dates flags and fixes, not the verb.
  const since = primary?.since ?? rosterSince(roster);

  return {
    verb,
    domain: ch?.domain ?? null,
    domainId: ch?.domainId ?? null,
    domainPurpose: ch?.domainPurpose ?? null,
    summary,
    since,
    /** The CLI surface, in render order. */
    cli: {
      /** Commands found elsewhere when no section below shows any. */
      fallback,
      /** Every `maddu <verb>` section of docs/03-cli-reference.md, in order. */
      sections: sections.map(({ primary: _p, ...s }) => s),
      /** Subcommands the code dispatches that nothing above shows. */
      more,
    },
    /** Every command block above, flattened (for counts and quick checks). */
    cliBlocks,
    /** Subcommands found in commands/<verb>.mjs. */
    subcommands: mod?.subs ?? [],
    /** The framework's own pick, from docs/capability-docs.json, unchanged. */
    deepDive,
    /** Site-side correction (RELATED_DOCS): when non-empty, the verb page
     *  shows these instead of `deepDive`. */
    related,
  };
});

for (const v of Object.keys(RELATED_DOCS)) {
  if (!(v in capDocs.verbs)) warnings.push(`RELATED_DOCS names "${v}", which is not a verb in capability-docs.json`);
}
for (const v of Object.keys(charterByVerb)) {
  if (!(v in capDocs.verbs)) warnings.push(`charter verb "${v}" is missing from capability-docs.json`);
}
for (const v of Object.keys(rosterByVerb)) {
  if (!(v in capDocs.verbs)) warnings.push(`roster verb "${v}" is missing from capability-docs.json`);
}
if (warnings.length) {
  console.warn('[gen-capabilities] drift detected:\n  - ' + warnings.join('\n  - '));
}

const payload = {
  schemaVersion: 2,
  frameworkVersion: SOURCE.version,
  generatedFrom: ['docs/charter.md', 'docs/03-cli-reference.md', 'docs/capability-docs.json', 'bin/maddu.mjs', 'commands/*.mjs'],
  docsBaseUrl: DOCS_BASE_URL,
  total: verbs.length,
  withCli: verbs.filter((v) => v.cliBlocks.length).length,
  withDeepDive: verbs.filter((v) => v.deepDive).length,
  verbs,
};

writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n', 'utf8');
console.log(`[gen-capabilities] wrote ${verbs.length} verbs → src/data/capabilities-detail.json (${payload.withCli} with CLI blocks, ${payload.withDeepDive} with deep-dive)`);
