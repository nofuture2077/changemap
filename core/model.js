export const LAYERS = ['functional', 'technical', 'runtime'];
export const CHANGES = ['added', 'modified', 'removed', 'replaced'];

const HOLDS = ['contains', 'runs', 'provides'];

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
