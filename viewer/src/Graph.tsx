import { useEffect, useMemo, useState } from 'react';
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { layoutLayer } from './layout';
import { LAYER_LABEL, LINK_WORDS, type Changemap, type CompareStatus, type Element, type Layer } from './types';

type ElementNode = Node<{ el: Element; elsewhere: string; dim: boolean; status?: CompareStatus }, 'element'>;

const PATH_KINDS = ['module', 'migration'];

const STATUS_LABEL: Record<CompareStatus, string> = { planned: 'as planned', unplanned: 'not planned', differs: 'differs from plan' };

function ElementCard({ data, selected }: NodeProps<ElementNode>) {
  const { el, elsewhere, dim, status } = data;
  // Paths read best as the file name, with repo and folder underneath
  const slash = PATH_KINDS.includes(el.kind) ? el.name.lastIndexOf('/') : -1;
  const file = slash > 0 ? el.name.slice(slash + 1) : el.name;
  const where = [el.repo, slash > 0 && el.name.slice(0, slash)].filter(Boolean).join(' · ');
  return (
    <div className={`card change-${el.change}${dim ? ' dim' : ''}${selected ? ' selected' : ''}`}>
      <Handle type="target" position={Position.Left} />
      <div className="card-top">
        <span className="kind">{el.kind}</span>
        {el.change !== 'unchanged' && <span className={`badge change-${el.change}`}>{el.change}</span>}
        {status && status !== 'planned' && <span className={`badge status-${status}`}>{STATUS_LABEL[status]}</span>}
      </div>
      <div className="card-name" title={el.name}>
        {file}
      </div>
      {(where || elsewhere) && (
        <div className="card-foot">
          <span className="where">{where}</span>
          {elsewhere && <span className="elsewhere">{elsewhere}</span>}
        </div>
      )}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

const nodeTypes = { element: ElementCard };

interface Props {
  doc: Changemap;
  layer: Layer;
  selected: string | null;
  traced: Set<string> | null;
  status: Map<string, CompareStatus> | null;
  onSelect: (id: string | null) => void;
}

export function Graph({ doc, layer, selected, traced, status, onSelect }: Props) {
  const [positions, setPositions] = useState<Map<string, { x: number; y: number }> | null>(null);

  useEffect(() => {
    let live = true;
    setPositions(null);
    layoutLayer(doc, layer).then((p) => live && setPositions(p));
    return () => {
      live = false;
    };
  }, [doc, layer]);

  const byId = useMemo(() => new Map(doc.elements.map((e) => [e.id, e])), [doc]);

  const nodes: ElementNode[] = useMemo(() => {
    if (!positions) return [];
    return doc.elements
      .filter((el) => el.layer === layer)
      .map((el) => {
        const other = new Map<Layer, number>();
        for (const l of doc.links) {
          const peer = l.from === el.id ? l.to : l.to === el.id ? l.from : null;
          const peerLayer = peer && byId.get(peer)?.layer;
          if (peerLayer && peerLayer !== layer) other.set(peerLayer, (other.get(peerLayer) ?? 0) + 1);
        }
        const elsewhere = [...other].map(([l, n]) => `${n} ${LAYER_LABEL[l].toLowerCase()}`).join(' · ');
        return {
          id: el.id,
          type: 'element' as const,
          position: positions.get(el.id) ?? { x: 0, y: 0 },
          selected: el.id === selected,
          data: { el, elsewhere: elsewhere && `↔ ${elsewhere}`, dim: !!traced && !traced.has(el.id), status: status?.get(el.id) },
        };
      });
  }, [doc, layer, positions, byId, selected, traced, status]);

  const edges: Edge[] = useMemo(
    () =>
      doc.links
        .filter((l) => byId.get(l.from)?.layer === layer && byId.get(l.to)?.layer === layer)
        .map((l, i) => {
          const change = l.kind === 'replacedBy' ? 'replaced' : (l.change ?? 'unchanged');
          const dim = !!traced && !(traced.has(l.from) && traced.has(l.to));
          return {
            id: `${i}`,
            source: l.from,
            target: l.to,
            label: LINK_WORDS[l.kind][0],
            className: `link change-${change}${dim ? ' dim' : ''}`,
            markerEnd: { type: MarkerType.ArrowClosed },
          };
        }),
    [doc, layer, byId, traced],
  );

  if (!positions) return <div className="graph-empty">Laying out…</div>;
  if (nodes.length === 0) return <div className="graph-empty">Nothing on the {LAYER_LABEL[layer].toLowerCase()} level.</div>;

  return (
    <ReactFlow
      key={layer}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodeClick={(_, n) => onSelect(n.id)}
      onPaneClick={() => onSelect(null)}
      nodesConnectable={false}
      nodesDraggable={false}
      fitView
      fitViewOptions={{ padding: 0.15, maxZoom: 1.1 }}
      minZoom={0.2}
      proOptions={{ hideAttribution: true }}
    >
      <Background gap={24} size={1} />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}
