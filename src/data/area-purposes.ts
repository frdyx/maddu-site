// area-purposes.ts — the eight charter purpose areas, as the site shows them.
//
// The framework's charter (docs/charter.md) owns which verb belongs to which
// area and the full purpose text; scripts/gen-capabilities.mjs copies both into
// capabilities-detail.json (domainId, domain, domainPurpose). This file adds
// only what the charter doesn't have: a display order for the areas and their
// verbs, and the site's short one-liner per area. `chartedAreas()` joins the
// two and refuses to build if they disagree, so /capabilities, /docs/capabilities
// and every generated verb page (one per verb in capabilities-detail.json) say
// the same thing and none of them hand-types a count.

import detail from './capabilities-detail.json';

/** The site's 12-second version of each area. The full charter text stays
 *  behind a disclosure on /capabilities and the verb pages. */
export const AREA_ONE_LINERS: Record<string, string> = {
  orchestration:
    'The one canonical loop — register a session, claim a lane, run a slice, release. Each transition is one event on the spine.',
  planning:
    'Decompose work into goals, phases, and plans that revise themselves — and hand off cleanly between sessions.',
  quality:
    'Gate every slice through tests, review, lint, and the doctor. Honesty enforced, not asserted.',
  tools:
    'The tool surface an agent reaches for mid-work: git, dependency installs, reusable skills, ad-hoc tasks.',
  trust:
    'Pin, verify, and approve everything that enters the workspace, gate a model factory’s hand-offs, and let lanes earn autonomy on the verified record.',
  memory:
    'Make work outlive the agent: operator-approved recall, a per-lane wiki, mined corrections, portable blueprints, a debt ledger, honest cost accounting, and a recommend-only evolution planner.',
  discovery:
    'Verify, watch, search, and replay everything on the spine — across one repo or your whole fleet.',
  lifecycle:
    'Install, upgrade, and wire the spine into your repos and agents. Plumbing, not workflow: verbose CLI, no slash on-ramp.',
};

/** Display order: areas, and the verbs inside each (the flow order, not
 *  alphabetical). Membership is checked against the charter by chartedAreas(). */
export const AREA_VERB_ORDER: [id: string, verbs: string[]][] = [
  ['orchestration', ['session', 'register', 'lane', 'slice', 'slice-stop', 'stop', 'worker', 'mailbox']],
  ['planning', ['pipeline', 'plan', 'goal', 'phase', 'loop', 'coordinator', 'team', 'advise', 'suggest', 'handoff']],
  ['quality', ['review', 'test', 'self-test', 'lint', 'format', 'doctor', 'architecture', 'ci']],
  ['tools', ['git', 'install', 'skill', 'task']],
  ['trust', ['trust', 'sources', 'approval', 'governance', 'autonomy', 'mcp', 'plugin', 'model']],
  ['memory', ['memory', 'wiki', 'learn', 'blueprint', 'debt', 'cost', 'usage', 'log', 'import', 'evolve']],
  ['discovery', ['status', 'events', 'spine', 'search', 'brief', 'orient', 'help', 'audit', 'insights', 'fleet', 'focus', 'export', 'experience']],
  ['lifecycle', ['init', 'start', 'upgrade', 'agents', 'hooks', 'workspace', 'global', 'runtime', 'schedule', 'checkpoint', 'auth', 'bridges']],
];

export interface ChartedArea {
  id: string;
  /** The charter's own domain title, e.g. "Orchestration core". */
  title: string;
  /** AREA_ONE_LINERS[id]. */
  oneLiner: string;
  /** The charter purpose exactly as docs/charter.md states it at the synced tag. */
  charter: string;
  /** AREA_VERB_ORDER[id], verified equal (as a set) to the charter's verbs. */
  verbs: string[];
}

/** The eight areas, joined with the generated charter data. Throws (fails the
 *  build) when a regenerated capabilities-detail.json moves, adds or drops a
 *  verb, so no page can ship a matrix that disagrees with the charter. */
export function chartedAreas(): ChartedArea[] {
  const byDomain = new Map<string, { title: string; charter: string; verbs: Set<string> }>();
  for (const v of detail.verbs) {
    if (!v.domainId || !v.domain || !v.domainPurpose) {
      throw new Error(`area-purposes: verb "${v.verb}" has no charter domain in capabilities-detail.json`);
    }
    const d = byDomain.get(v.domainId) ?? { title: v.domain, charter: v.domainPurpose, verbs: new Set<string>() };
    d.verbs.add(v.verb);
    byDomain.set(v.domainId, d);
  }
  if (byDomain.size !== AREA_VERB_ORDER.length) {
    throw new Error(`area-purposes: the charter has ${byDomain.size} areas, AREA_VERB_ORDER lists ${AREA_VERB_ORDER.length}`);
  }
  return AREA_VERB_ORDER.map(([id, verbs]) => {
    const d = byDomain.get(id);
    if (!d) throw new Error(`area-purposes: no charter domain "${id}" in capabilities-detail.json`);
    const listed = new Set(verbs);
    const off = [...d.verbs].filter((v) => !listed.has(v)).concat(verbs.filter((v) => !d.verbs.has(v)));
    if (off.length || listed.size !== verbs.length) {
      throw new Error(`area-purposes: "${id}" verbs disagree with the charter: ${off.join(', ') || 'duplicate entry'}`);
    }
    const oneLiner = AREA_ONE_LINERS[id];
    if (!oneLiner) throw new Error(`area-purposes: no one-liner for "${id}"`);
    return { id, title: d.title, oneLiner, charter: d.charter, verbs };
  });
}
