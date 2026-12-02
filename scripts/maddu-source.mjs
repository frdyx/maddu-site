// maddu-source.mjs — where the site generators read the framework from.
//
// The generators (gen-docs.mjs, gen-capabilities.mjs) publish whatever they
// read. The framework's working checkout (../maddu) lags the release and holds
// private, unreleased, untracked work, so it is never read implicitly. A run
// names its source explicitly, one of:
//
//   MADDU_REPO=<dir>   a release snapshot directory (e.g. `git archive` of a
//                      tag). If <dir> is inside a git work tree, it must have
//                      no untracked or modified files under the paths read.
//   MADDU_TAG=v1.2.3   a release tag; its files are read straight out of the
//                      framework repo's object store (`git ls-tree` +
//                      `git cat-file`) into a temp dir. Read-only for the repo:
//                      no checkout, no worktree, no index or ref change.
//                      MADDU_GIT overrides the repo path (default ../maddu).
//
// Neither set: refuse, with one exception — inside `npm run build` (CI has no
// framework repo) the generators keep the committed outputs and read nothing.
//
// CLI (used by deploy.sh to give every build step one shared snapshot):
//   node scripts/maddu-source.mjs latest-tag          → prints e.g. v1.158.0
//   node scripts/maddu-source.mjs extract <tag> [dir] → prints the snapshot dir

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const siteRoot = resolve(here, '..');

/** Framework paths the generators read. Everything else stays in the repo. */
export const SOURCE_PATHS = ['docs', 'bin', 'commands', 'version.json'];

class SourceError extends Error {}

function git(args, opts = {}) {
  const r = spawnSync('git', args, { maxBuffer: 1 << 30, ...opts });
  if (r.error) throw new SourceError(`git ${args.join(' ')}: ${r.error.message}`);
  if (r.status !== 0) {
    throw new SourceError(`git ${args.join(' ')} exited ${r.status}: ${String(r.stderr || '').trim()}`);
  }
  return r.stdout;
}

const frameworkGitDir = () => resolve(process.env.MADDU_GIT || join(siteRoot, '..', 'maddu'));

/** Newest `v*` tag in the framework repo (version sort). Read-only. */
export function latestTag(repo = frameworkGitDir()) {
  const out = String(git(['-C', repo, 'tag', '--list', 'v*', '--sort=-v:refname'])).split(/\r?\n/).filter(Boolean);
  if (!out.length) throw new SourceError(`no v* tags in ${repo}`);
  return out[0];
}

/**
 * Write the SOURCE_PATHS of <tag> into <dest> from the object store. Uses one
 * `git cat-file --batch` process; never touches the repo's work tree or index.
 */
export function extractTag(tag, dest, repo = frameworkGitDir()) {
  if (!/^v\d+(\.\d+)*([.-][A-Za-z0-9.-]+)?$/.test(tag)) throw new SourceError(`MADDU_TAG "${tag}" is not a release tag (expected v<major>.<minor>.<patch>)`);
  if (!existsSync(repo)) throw new SourceError(`MADDU_TAG needs the framework repo, not found at ${repo} (set MADDU_GIT)`);
  try { git(['-C', repo, 'rev-parse', '--verify', '--quiet', `${tag}^{commit}`]); }
  catch { throw new SourceError(`tag ${tag} not found in ${repo}`); }
  const names = String(git(['-C', repo, 'ls-tree', '-r', '-z', '--name-only', tag, '--', ...SOURCE_PATHS]))
    .split('\0').filter(Boolean);
  if (!names.some((n) => n.startsWith('docs/'))) throw new SourceError(`tag ${tag} has no docs/ tree`);
  const input = names.map((n) => `${tag}:${n}\n`).join('');
  const buf = git(['-C', repo, 'cat-file', '--batch'], { input });
  let pos = 0;
  for (const name of names) {
    const nl = buf.indexOf(0x0a, pos);
    const header = buf.subarray(pos, nl).toString('utf8');
    const m = header.match(/^[0-9a-f]+ (\w+) (\d+)$/);
    if (!m) throw new SourceError(`cat-file: unexpected header for ${name}: "${header}"`);
    const size = Number(m[2]);
    const body = buf.subarray(nl + 1, nl + 1 + size);
    pos = nl + 1 + size + 1; // trailing LF after each object
    if (m[1] !== 'blob') continue; // submodule commits etc.
    const out = join(dest, ...name.split('/'));
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, body);
  }
  writeFileSync(join(dest, '.maddu-source'), `${tag}\n`, 'utf8');
  return names.length;
}

/** Refuse a MADDU_REPO that is a git work tree with untracked/modified source files. */
function assertCleanSnapshot(dir) {
  const inside = spawnSync('git', ['-C', dir, 'rev-parse', '--is-inside-work-tree'], { encoding: 'utf8' });
  if (inside.status !== 0 || inside.stdout.trim() !== 'true') return; // a plain snapshot dir
  const present = SOURCE_PATHS.filter((p) => existsSync(join(dir, p)));
  const status = String(git(['-C', dir, 'status', '--porcelain', '--untracked-files=all', '--', ...present], { encoding: 'utf8' }))
    .split(/\r?\n/).filter(Boolean);
  if (status.length) {
    const shown = status.slice(0, 10).map((l) => `      ${l}`).join('\n');
    throw new SourceError(
      `MADDU_REPO=${dir} is a git checkout with ${status.length} untracked or modified file(s) under ${present.join(', ')}:\n${shown}` +
      `${status.length > 10 ? '\n      …' : ''}\n` +
      `    The generators publish what they read, so a dirty checkout could leak unreleased work.\n` +
      `    Use MADDU_TAG=v<version> instead, or point MADDU_REPO at a clean release snapshot.`,
    );
  }
}

function readVersion(dir) {
  const p = join(dir, 'version.json');
  if (!existsSync(p)) throw new SourceError(`no version.json in ${dir} — not a framework snapshot`);
  const v = JSON.parse(readFileSync(p, 'utf8'));
  if (!v.version) throw new SourceError(`${p} has no "version"`);
  return v;
}

/**
 * Resolve the framework source for a generator. Returns
 *   { skip: true }                                  — keep committed outputs
 *   { dir, version, released, phase, label, cleanup } — read from `dir`
 * Exits the process with a clear message on any refusal.
 */
export function resolveMadduSource(tool) {
  const fail = (msg) => {
    console.error(`[${tool}] ${msg}`);
    process.exit(1);
  };
  const repoEnv = process.env.MADDU_REPO;
  const tagEnv = process.env.MADDU_TAG;
  try {
    if (repoEnv && tagEnv) throw new SourceError('set MADDU_REPO or MADDU_TAG, not both');
    if (!repoEnv && !tagEnv) {
      if (process.env.npm_lifecycle_event === 'build') {
        console.log(`[${tool}] no MADDU_REPO / MADDU_TAG — keeping the committed outputs (nothing read from any framework checkout)`);
        return { skip: true };
      }
      throw new SourceError(
        'no framework source given. The working checkout is never read implicitly.\n' +
        '    MADDU_TAG=v1.158.0 node scripts/<gen>.mjs        (reads the tag from ../maddu, read-only)\n' +
        '    MADDU_REPO=<release snapshot dir> node scripts/<gen>.mjs',
      );
    }
    if (repoEnv) {
      const dir = resolve(repoEnv);
      if (!existsSync(join(dir, 'docs')) || !statSync(join(dir, 'docs')).isDirectory()) {
        throw new SourceError(`MADDU_REPO=${dir} has no docs/ directory`);
      }
      assertCleanSnapshot(dir);
      const v = readVersion(dir);
      return { dir, version: v.version, released: v.released ?? null, phase: v.phase ?? null, label: `snapshot ${dir}`, cleanup: () => {} };
    }
    const dir = mkdtempSync(join(tmpdir(), 'maddu-site-src-'));
    const cleanup = () => rmSync(dir, { recursive: true, force: true });
    process.on('exit', cleanup);
    extractTag(tagEnv, dir);
    const v = readVersion(dir);
    if (`v${v.version}` !== tagEnv) {
      throw new SourceError(`tag ${tagEnv} carries version.json ${v.version} — refusing to pin links to a version the tag doesn't state`);
    }
    return { dir, version: v.version, released: v.released ?? null, phase: v.phase ?? null, label: `tag ${tagEnv}`, cleanup };
  } catch (e) {
    if (e instanceof SourceError) fail(e.message);
    throw e;
  }
}

// ── CLI ──────────────────────────────────────────────────────────────────
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, a, b] = process.argv.slice(2);
  try {
    if (cmd === 'latest-tag') {
      console.log(latestTag());
    } else if (cmd === 'extract' && a) {
      const dest = b ? resolve(b) : mkdtempSync(join(tmpdir(), `maddu-${a}-`));
      mkdirSync(dest, { recursive: true });
      extractTag(a, dest);
      console.log(dest);
    } else {
      console.error('usage: node scripts/maddu-source.mjs latest-tag | extract <tag> [dir]');
      process.exit(2);
    }
  } catch (e) {
    console.error(`[maddu-source] ${e.message}`);
    process.exit(1);
  }
}
