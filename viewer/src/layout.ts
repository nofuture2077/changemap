import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import type { Changemap, Layer } from './types';

export const NODE_W = 240;
export const NODE_H = 76;
export const GROUP_HEAD = 52;

const elk = new ELK();

export interface Group {
  id: string;
  label: string;
  /** Short line under the label, e.g. the number of changes */
  sub: string;
  /** Index into the topic colours; -1 for the grey "shared" group */
  tone: number;
  members: string[];
}

export interface Placed {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Group the element sits in; its x and y are then relative to that group */
  parent?: string;
}

const FLOW = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.spacing.nodeNode': '24',
  'elk.layered.spacing.nodeNodeBetweenLayers': '72',
  'elk.spacing.componentComponent': '32',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
};

/**
 * Positions of one layer's elements. Without groups they flow left to right along their links.
 * With groups, each group is laid out on its own and the groups are packed apart from each other,
 * so what belongs together is seen together.
 */
export async function layoutLayer(doc: Changemap, layer: Layer, groups: Group[] | null): Promise<Map<string, Placed>> {
  const ids = new Set(doc.elements.filter((e) => e.layer === layer).map((e) => e.id));
  const edgesWithin = (members: Set<string>) =>
    doc.links
      .filter((l) => members.has(l.from) && members.has(l.to))
      .map((l, i) => ({ id: `e${i}`, sources: [l.from], targets: [l.to] }));
  const leaf = (id: string): ElkNode => ({ id, width: NODE_W, height: NODE_H });

  if (!groups || groups.length < 2) {
    const graph = await elk.layout({ id: 'root', layoutOptions: FLOW, children: [...ids].map(leaf), edges: edgesWithin(ids) });
    return new Map((graph.children ?? []).map((c) => [c.id, { x: c.x ?? 0, y: c.y ?? 0, w: NODE_W, h: NODE_H }]));
  }

  // Each group on its own, then the boxes packed in reading order
  const boxes = await Promise.all(
    groups.map(async (g) => {
      const members = new Set(g.members);
      const inner: ElkNode = await elk.layout({
        id: g.id,
        layoutOptions: { ...FLOW, 'elk.padding': `[top=${GROUP_HEAD + 14},left=18,bottom=18,right=18]` },
        children: g.members.map(leaf),
        edges: edgesWithin(members),
      });
      return { g, inner, w: Math.max(inner.width ?? 0, 340), h: inner.height ?? 0 };
    }),
  );
  const packed = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'rectpacking',
      'elk.aspectRatio': '1.7',
      'elk.spacing.nodeNode': '56',
      'elk.rectpacking.widthApproximation.optimizationGoal': 'MAX_SCALE_DRIVEN',
    },
    children: boxes.map((b) => ({ id: b.g.id, width: b.w, height: b.h })),
  });

  const out = new Map<string, Placed>();
  for (const b of boxes) {
    const at = packed.children?.find((c) => c.id === b.g.id);
    out.set(b.g.id, { x: at?.x ?? 0, y: at?.y ?? 0, w: at?.width ?? b.w, h: at?.height ?? b.h });
    for (const c of b.inner.children ?? []) out.set(c.id, { x: c.x ?? 0, y: c.y ?? 0, w: NODE_W, h: NODE_H, parent: b.g.id });
  }
  return out;
}
