import ELK from 'elkjs/lib/elk.bundled.js';
import type { Changemap, Layer } from './types';

export const NODE_W = 240;
export const NODE_H = 76;

const elk = new ELK();

/** Positions of one layer's elements, laid out left to right along their links. */
export async function layoutLayer(doc: Changemap, layer: Layer): Promise<Map<string, { x: number; y: number }>> {
  const ids = new Set(doc.elements.filter((e) => e.layer === layer).map((e) => e.id));
  const graph = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.spacing.nodeNode': '28',
      'elk.layered.spacing.nodeNodeBetweenLayers': '90',
      'elk.spacing.componentComponent': '48',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
    },
    children: [...ids].map((id) => ({ id, width: NODE_W, height: NODE_H })),
    edges: doc.links
      .filter((l) => ids.has(l.from) && ids.has(l.to))
      .map((l, i) => ({ id: `e${i}`, sources: [l.from], targets: [l.to] })),
  });
  return new Map((graph.children ?? []).map((c) => [c.id, { x: c.x ?? 0, y: c.y ?? 0 }]));
}
