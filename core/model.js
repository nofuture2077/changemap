export const LAYERS = ['functional', 'technical', 'runtime'];
export const CHANGES = ['added', 'modified', 'removed', 'replaced'];

const HOLDS = ['contains', 'runs', 'provides'];
const CONTAINERS = ['service', 'app', 'process', 'pod', 'container'];

/**
 * What one element is tied to across the levels:
 * - its direct neighbours (any link, both ways),
 * - what it holds, transitively (a process → its service → its modules), and the features those realize,
 * - for everything so far, what holds it, transitively (an endpoint → its module → its service → its process).
 * @returns {Set<string>} ids, including `id`
 */
export function trace(doc, id) {
  const out = new Set([id]);
  for (const l of doc.links) {
    if (l.from === id) out.add(l.to);
    if (l.to === id) out.add(l.from);
  }
  const closure = (start, step) => {
    const found = new Set();
    let frontier = [...start];
    while (frontier.length) {
      const next = [];
      for (const l of doc.links) {
        const hit = step(l, frontier);
        if (hit && !found.has(hit) && !start.has(hit)) {
          found.add(hit);
          next.push(hit);
        }
      }
      frontier = next;
    }
    return found;
  };
  const held = closure(new Set([id]), (l, f) => HOLDS.includes(l.kind) && f.includes(l.from) && l.to);
  for (const h of held) out.add(h);
  for (const l of doc.links) if (l.kind === 'realizedBy' && held.has(l.to)) out.add(l.from);
  for (const h of closure(out, (l, f) => HOLDS.includes(l.kind) && f.includes(l.to) && l.from)) out.add(h);
  return out;
}

/**
 * Per layer, per kind: how many elements are added, modified, removed, replaced.
 * @returns {Record<string, Array<{kind: string} & Record<string, number>>>}
 */
export function summarize(doc) {
  const out = Object.fromEntries(LAYERS.map((l) => [l, []]));
  for (const el of doc.elements) {
    if (el.change === 'unchanged') continue;
    const rows = out[el.layer];
    let row = rows.find((r) => r.kind === el.kind);
    if (!row) {
      row = { kind: el.kind, added: 0, modified: 0, removed: 0, replaced: 0 };
      rows.push(row);
    }
    row[el.change]++;
  }
  return out;
}

const key = (el) => `${el.layer}|${el.kind}|${el.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

/**
 * Lines up a plan and a diff changemap by layer, kind and name.
 * @returns {{ missing: any[], unplanned: any[], differs: Array<{plan: any, diff: any}>, matched: number, status: Map<string, 'planned'|'unplanned'|'differs'> }}
 *   status is keyed by the diff's element ids
 */
export function compare(plan, diff) {
  const changed = (doc) => new Map(doc.elements.filter((e) => e.change !== 'unchanged').map((e) => [key(e), e]));
  const planned = changed(plan);
  const built = changed(diff);
  const result = { missing: [], unplanned: [], differs: [], matched: 0, status: new Map() };
  for (const [k, p] of planned) {
    const d = built.get(k);
    if (!d) result.missing.push(p);
    else if (d.change !== p.change) {
      result.differs.push({ plan: p, diff: d });
      result.status.set(d.id, 'differs');
    } else {
      result.matched++;
      result.status.set(d.id, 'planned');
    }
  }
  for (const [k, d] of built) {
    if (!planned.has(k)) {
      result.unplanned.push(d);
      result.status.set(d.id, 'unplanned');
    }
  }
  return result;
}

/**
 * Splits a change into topics, so connected parts can be shown apart from the rest.
 * Changed features that are realized by a shared element form one topic. Every other element
 * belongs to the topic it is closest to over links (both ways, on all levels). Elements that are
 * equally close to several topics, or to none, are 'shared'.
 * @returns {{ topics: Array<{id: string, name: string, features: string[]}>, of: Map<string, string> }}
 *   of: element id → topic id or 'shared'
 */
export function topics(doc) {
  const byId = new Map(doc.elements.map((e) => [e.id, e]));
  const features = doc.elements.filter((e) => e.layer === 'functional' && e.change !== 'unchanged').map((e) => e.id);

  // Features that share a realizing element are one topic
  const root = new Map(features.map((f) => [f, f]));
  const find = (f) => (root.get(f) === f ? f : find(root.get(f)));
  const realizedBy = new Map();
  for (const l of doc.links) {
    if (l.kind !== 'realizedBy' || !root.has(l.from)) continue;
    const other = realizedBy.get(l.to);
    if (other) root.set(find(l.from), find(other));
    else realizedBy.set(l.to, l.from);
  }
  const groups = new Map();
  for (const f of features) groups.set(find(f), [...(groups.get(find(f)) ?? []), f]);
  const list = [...groups.values()].map((fs, i) => ({ id: `topic-${i + 1}`, name: fs.map((f) => byId.get(f).name).join(' · '), features: fs }));

  // Nearest topic, breadth first from all features at once. Links between two changed features
  // are not followed: most features build on another one, and that would join their topics.
  const neighbours = new Map(doc.elements.map((e) => [e.id, []]));
  for (const l of doc.links) {
    if (root.has(l.from) && root.has(l.to)) continue;
    neighbours.get(l.from)?.push(l.to);
    neighbours.get(l.to)?.push(l.from);
  }
  const owners = new Map();
  for (const t of list) for (const f of t.features) owners.set(f, new Set([t.id]));
  let frontier = [...owners.keys()];
  while (frontier.length) {
    const next = new Map();
    for (const id of frontier) {
      for (const n of neighbours.get(id)) {
        if (owners.has(n)) continue;
        if (!next.has(n)) next.set(n, new Set());
        for (const t of owners.get(id)) next.get(n).add(t);
      }
    }
    for (const [n, ts] of next) owners.set(n, ts);
    frontier = [...next.keys()];
  }

  const of = new Map(doc.elements.map((e) => {
    const ts = owners.get(e.id);
    return [e.id, ts?.size === 1 ? [...ts][0] : 'shared'];
  }));

  // A service, app or process belongs to a topic only when all it holds does
  const holds = new Map();
  for (const l of doc.links) {
    if (l.kind !== 'contains' && l.kind !== 'runs') continue;
    if (!CONTAINERS.includes(byId.get(l.from)?.kind)) continue;
    holds.set(l.from, [...(holds.get(l.from) ?? []), l.to]);
  }
  for (let pass = 0; pass < 3; pass++) {
    for (const [id, held] of holds) {
      const ts = new Set(held.map((h) => of.get(h)));
      of.set(id, ts.size === 1 ? [...ts][0] : 'shared');
    }
  }
  return { topics: list, of };
}
