import { useEffect, useMemo, useState } from 'react';
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { layoutLayer, type Group, type Placed } from './layout';
import { LAYER_LABEL, LINK_WORDS, type Changemap, type CompareStatus, type Element, type Layer, type Topics } from './types';

export type Grouping = 'topic' | 'repo' | 'none';

type ElementNode = Node<{ el: Element; elsewhere: string; dim: boolean; status?: CompareStatus }, 'element'>;
type GroupNode = Node<{ group: Group; dim: boolean }, 'group'>;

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

function GroupBox({ data }: NodeProps<GroupNode>) {
  const { group, dim } = data;
  return (
    <div className={`group tone-${group.tone < 0 ? 'shared' : group.tone % 6}${dim ? ' dim' : ''}`}>
      <div className="group-head">
        <div className="group-label" title={group.label}>
          {group.label}
        </div>
        <div className="group-sub">{group.sub}</div>
      </div>
      {SIDES.map((side) => (
        <span key={side.id}>
          <Handle type="source" id={`s-${side.id}`} position={side.pos} />
          <Handle type="target" id={`t-${side.id}`} position={side.pos} />
        </span>
      ))}
    </div>
  );
}

const SIDES = [
  { id: 'l', pos: Position.Left },
  { id: 'r', pos: Position.Right },
  { id: 't', pos: Position.Top },
  { id: 'b', pos: Position.Bottom },
];
const OPPOSITE: Record<string, string> = { l: 'r', r: 'l', t: 'b', b: 't' };

/** The side of box a that faces box b */
function facing(a: Placed, b: Placed): string {
  const dx = b.x + b.w / 2 - (a.x + a.w / 2);
  const dy = b.y + b.h / 2 - (a.y + a.h / 2);
  // Compare against the gap the boxes leave, so stacked boxes connect top to bottom
  const gapX = Math.abs(dx) - (a.w + b.w) / 2;
  const gapY = Math.abs(dy) - (a.h + b.h) / 2;
  if (gapX >= gapY) return dx > 0 ? 'r' : 'l';
  return dy > 0 ? 'b' : 't';
}

const nodeTypes = { element: ElementCard, group: GroupBox };

/** The groups of one layer, in the order they are packed. */
function groupsOf(doc: Changemap, layer: Layer, grouping: Grouping, topics: Topics): Group[] | null {
  const els = doc.elements.filter((e) => e.layer === layer);
  const make = (id: string, label: string, tone: number, members: Element[]): Group => {
    const changed = members.filter((m) => m.change !== 'unchanged').length;
    return { id: `group:${id}`, label, tone, members: members.map((m) => m.id), sub: `${changed} changed · ${members.length - changed} context` };
  };
  if (grouping === 'topic') {
    const groups = topics.topics.map((t, i) => make(t.id, t.name, i, els.filter((e) => topics.of.get(e.id) === t.id)));
    groups.push(make('shared', 'Shared by several topics', -1, els.filter((e) => topics.of.get(e.id) === 'shared')));
    return groups.filter((g) => g.members.length);
  }
  if (grouping === 'repo') {
    const repos = [...new Set(els.map((e) => e.repo ?? ''))].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)));
    return repos.map((r, i) => make(r || '-', r || 'Outside the repos', r ? i : -1, els.filter((e) => (e.repo ?? '') === r)));
  }
  return null;
}

interface Props {
  doc: Changemap;
  layer: Layer;
  topics: Topics;
  grouping: Grouping;
  onGrouping: (g: Grouping) => void;
  selected: string | null;
  traced: Set<string> | null;
  status: Map<string, CompareStatus> | null;
  onSelect: (id: string | null) => void;
}

export function Graph({ doc, layer, topics, grouping, onGrouping, selected, traced, status, onSelect }: Props) {
  const hasRepos = doc.elements.some((e) => e.layer === layer && e.repo);
  const effective: Grouping = grouping === 'repo' && !hasRepos ? 'topic' : grouping;
  const groups = useMemo(() => groupsOf(doc, layer, effective, topics), [doc, layer, effective, topics]);
  const [placed, setPlaced] = useState<Map<string, Placed> | null>(null);

  useEffect(() => {
    let live = true;
    setPlaced(null);
    layoutLayer(doc, layer, groups).then((p) => live && setPlaced(p));
    return () => {
      live = false;
    };
  }, [doc, layer, groups]);

  const byId = useMemo(() => new Map(doc.elements.map((e) => [e.id, e])), [doc]);

  const nodes: Node[] = useMemo(() => {
    if (!placed) return [];
    const boxes: GroupNode[] = (groups ?? [])
      .filter((g) => placed.has(g.id))
      .map((g) => {
        const p = placed.get(g.id)!;
        return {
          id: g.id,
          type: 'group' as const,
          position: { x: p.x, y: p.y },
          style: { width: p.w, height: p.h },
          selectable: false,
          zIndex: -1,
          data: { group: g, dim: !!traced && !g.members.some((m) => traced.has(m)) },
        };
      });
    const cards: ElementNode[] = doc.elements
      .filter((el) => el.layer === layer)
      .map((el) => {
        const other = new Map<Layer, number>();
        for (const l of doc.links) {
          const peer = l.from === el.id ? l.to : l.to === el.id ? l.from : null;
          const peerLayer = peer && byId.get(peer)?.layer;
          if (peerLayer && peerLayer !== layer) other.set(peerLayer, (other.get(peerLayer) ?? 0) + 1);
        }
        const elsewhere = [...other].map(([l, n]) => `${n} ${LAYER_LABEL[l].toLowerCase()}`).join(' · ');
        const p = placed.get(el.id);
        return {
          id: el.id,
          type: 'element' as const,
          position: { x: p?.x ?? 0, y: p?.y ?? 0 },
          parentId: p?.parent,
          selected: el.id === selected,
          data: { el, elsewhere: elsewhere && `↔ ${elsewhere}`, dim: !!traced && !traced.has(el.id), status: status?.get(el.id) },
        };
      });
    return [...boxes, ...cards];
  }, [doc, layer, groups, placed, byId, selected, traced, status]);

  const edges: Edge[] = useMemo(() => {
    const groupOf = new Map<string, string>();
    for (const g of groups ?? []) for (const m of g.members) groupOf.set(m, g.id);
    const between = new Map<string, { from: string; to: string; n: number }>();
    const out: Edge[] = [];
    doc.links
      .filter((l) => byId.get(l.from)?.layer === layer && byId.get(l.to)?.layer === layer)
      .forEach((l, i) => {
        const change = l.kind === 'replacedBy' ? 'replaced' : (l.change ?? 'unchanged');
        const onTrace = !!traced && traced.has(l.from) && traced.has(l.to);
        const dim = !!traced && !onTrace;
        const [ga, gb] = [groupOf.get(l.from), groupOf.get(l.to)];
        const cross = ga !== gb;
        if (cross && ga && gb) {
          // Links between groups are drawn once per pair of groups; the single links show on selection
          const key = [ga, gb].sort().join('|');
          const agg = between.get(key) ?? { from: ga, to: gb, n: 0 };
          agg.n++;
          between.set(key, agg);
        }
        out.push({
          id: `${i}`,
          source: l.from,
          target: l.to,
          hidden: cross && !onTrace,
          // Words only on the links of the selected element, so the picture stays calm
          label: onTrace ? LINK_WORDS[l.kind][0] : undefined,
          className: `link change-${change}${dim ? ' dim' : ''}${cross ? ' cross' : ''}${onTrace ? ' on-trace' : ''}`,
          zIndex: onTrace ? 1 : 0,
          markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
        });
      });
    for (const [key, agg] of between) {
      const a = placed?.get(agg.from);
      const b = placed?.get(agg.to);
      if (!a || !b) continue;
      const side = facing(a, b);
      out.push({
        id: `between:${key}`,
        source: agg.from,
        target: agg.to,
        sourceHandle: `s-${side}`,
        targetHandle: `t-${OPPOSITE[side]}`,
        type: 'straight',
        label: `${agg.n} link${agg.n > 1 ? 's' : ''}`,
        className: `group-link${traced ? ' dim' : ''}`,
      });
    }
    return out;
  }, [doc, layer, groups, placed, byId, traced]);

  const empty = doc.elements.every((e) => e.layer !== layer);

  return (
    <>
      {!empty && (
        <div className="graph-tools">
          <span>Group by</span>
          {(['topic', 'repo', 'none'] as const).map((g) => (
            <button key={g} className={effective === g ? 'on' : ''} disabled={g === 'repo' && !hasRepos} onClick={() => onGrouping(g)}>
              {g === 'none' ? 'nothing' : g}
            </button>
          ))}
        </div>
      )}
      {empty ? (
        <div className="graph-empty">Nothing on the {LAYER_LABEL[layer].toLowerCase()} level.</div>
      ) : !placed ? (
        <div className="graph-empty">Laying out…</div>
      ) : (
        <ReactFlow
          key={`${layer}|${effective}`}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodeClick={(_, n) => onSelect(n.type === 'element' ? n.id : null)}
          onPaneClick={() => onSelect(null)}
          nodesConnectable={false}
          nodesDraggable={false}
          fitView
          fitViewOptions={{ padding: { top: '64px', right: '24px', bottom: '24px', left: '24px' }, maxZoom: 1.1 }}
          minZoom={0.15}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={24} size={1} />
          <Controls showInteractive={false} />
        </ReactFlow>
      )}
    </>
  );
}
