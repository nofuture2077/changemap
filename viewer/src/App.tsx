import { useCallback, useEffect, useMemo, useState } from 'react';
import { check } from '../../core/check.js';
import { compare, topics as findTopics, trace } from '../../core/model.js';
import { Compare } from './Compare';
import { DocDetails, ElementDetails } from './Details';
import { Graph, type Grouping } from './Graph';
import { linkTo, packedIn, unpack } from './share';
import { LAYER_LABEL, type Changemap, type CompareStatus, type Element, type Layer, type Loaded, type Topics } from './types';

type View = Layer | 'compare';
const LAYERS: Layer[] = ['functional', 'technical', 'runtime'];

function load(name: string, text: string): Loaded {
  try {
    const doc = JSON.parse(text);
    const problems = check(doc);
    return { name, doc: problems.length ? null : (doc as Changemap), problems };
  } catch (e) {
    return { name, doc: null, problems: [(e as Error).message] };
  }
}

export function App() {
  const [files, setFiles] = useState<Loaded[]>([]);
  const [active, setActive] = useState(0);
  const [view, setView] = useState<View>(() => (new URLSearchParams(location.search).get('view') as View) || 'functional');
  const [selected, setSelected] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [grouping, setGrouping] = useState<Grouping>(() => (new URLSearchParams(location.search).get('group') as Grouping) || 'topic');

  const add = useCallback((loaded: Loaded[]) => {
    setFiles((prev) => [...prev.filter((p) => !loaded.some((l) => l.name === p.name)), ...loaded]);
    setActive(0);
    setSelected(null);
  }, []);

  useEffect(() => {
    const urls = new URLSearchParams(location.search).getAll('file');
    if (urls.length === 0) return;
    Promise.all(
      urls.map((u) =>
        fetch(u)
          .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${u}: HTTP ${r.status}`))))
          .then((t) => load(u, t))
          .catch((e: Error) => ({ name: u, doc: null, problems: [e.message] })),
      ),
    )
      .then(add)
      .then(() => setSelected(new URLSearchParams(location.search).get('select')));
  }, [add]);

  // Changemaps in the URL after # replace what is open, also when the hash changes later
  useEffect(() => {
    const fromHash = async () => {
      const packed = packedIn(location.hash);
      if (packed.length === 0) return;
      const loaded = await Promise.all(
        packed.map((p, i) =>
          unpack(p)
            .then((t) => load(`link ${i + 1}`, t))
            .catch(() => ({ name: `link ${i + 1}`, doc: null, problems: ['the link is cut off or damaged'] })),
        ),
      );
      setFiles(loaded);
      setActive(0);
      setSelected(null);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, []);

  const [copied, setCopied] = useState(false);
  const copyLink = async () => {
    const url = await linkTo(files.filter((f) => f.doc).map((f) => f.doc));
    history.replaceState(null, '', url);
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const openFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    add(await Promise.all([...list].map(async (f) => load(f.name, await f.text()))));
  };

  // Plans and diffs are compared when both kinds are loaded: the first of each.
  const plan = files.findIndex((f) => f.doc?.source.kind === 'plan');
  const diff = files.findIndex((f) => f.doc?.source.kind === 'diff');
  const comparison = useMemo(() => (plan >= 0 && diff >= 0 ? compare(files[plan].doc, files[diff].doc) : null), [files, plan, diff]);

  const current = files[active];
  const doc = current?.doc ?? null;
  const status: Map<string, CompareStatus> | null = comparison && active === diff ? comparison.status : null;
  const topics: Topics | null = useMemo(() => (doc ? findTopics(doc) : null), [doc]);
  const traced = useMemo(() => (doc && selected ? trace(doc, selected) : null), [doc, selected]);
  const byId = useMemo(() => new Map((doc?.elements ?? []).map((e) => [e.id, e])), [doc]);
  const selectedEl = selected ? byId.get(selected) : undefined;

  const jump = (id: string) => {
    const el = byId.get(id);
    if (!el) return;
    setView(el.layer);
    setSelected(id);
  };
  const openIn = (fileIndex: number) => (id: string) => {
    const el = files[fileIndex].doc!.elements.find((e: Element) => e.id === id)!;
    setActive(fileIndex);
    setView(el.layer);
    setSelected(id);
  };

  const effectiveView: View = view === 'compare' && !comparison ? 'functional' : view;

  return (
    <div
      className={`app${dragging ? ' dragging' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        openFiles(e.dataTransfer.files);
      }}
    >
      <header className="top">
        <div className="brand">Changemap</div>
        {files.length > 1 && (
          <nav className="files">
            {files.map((f, i) => (
              <button
                key={f.name}
                className={i === active ? 'on' : ''}
                onClick={() => {
                  setActive(i);
                  setSelected(null);
                }}
              >
                {f.doc ? <span className={`badge kind-${f.doc.source.kind}`}>{f.doc.source.kind}</span> : <span className="badge bad">invalid</span>}
                {f.doc?.title ?? f.name}
              </button>
            ))}
          </nav>
        )}
        {files.some((f) => f.doc) && (
          <button className="share" onClick={copyLink} title="A link with the open changemaps inside it; nothing is uploaded">
            {copied ? 'Link copied' : 'Copy link'}
          </button>
        )}
        <label className="open">
          Open files…
          <input type="file" accept=".json,application/json" multiple onChange={(e) => openFiles(e.target.files)} />
        </label>
      </header>

      {!current && (
        <main className="empty">
          <h1>Drop changemap files here</h1>
          <p>
            One file shows a change on three levels. Load a <em>plan</em> and a <em>diff</em> of the same change to see what was built differently.
          </p>
          <p>
            <a href="?file=examples/givehub.plan.json&file=examples/givehub.diff.json">Open the example</a>: a plan and a diff of one made-up change.
          </p>
        </main>
      )}

      {current && !doc && (
        <main className="empty">
          <h1>{current.name} is not a valid changemap</h1>
          <ul className="problems">
            {current.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </main>
      )}

      {doc && (
        <>
          <nav className="tabs">
            {LAYERS.map((layer) => {
              const inLayer = doc.elements.filter((e) => e.layer === layer);
              const changed = inLayer.filter((e) => e.change !== 'unchanged').length;
              const linked = traced ? inLayer.filter((e) => traced.has(e.id)).length : 0;
              return (
                <button key={layer} className={effectiveView === layer ? 'on' : ''} onClick={() => setView(layer)}>
                  {LAYER_LABEL[layer]}
                  <span className="tab-count">{changed} changed</span>
                  {traced && <span className="tab-linked">{linked} linked</span>}
                </button>
              );
            })}
            {comparison && (
              <button className={effectiveView === 'compare' ? 'on' : ''} onClick={() => setView('compare')}>
                Plan vs. diff
                <span className="tab-count">{comparison.missing.length + comparison.unplanned.length + comparison.differs.length} off-plan</span>
              </button>
            )}
          </nav>
          <main className="body">
            {effectiveView === 'compare' ? (
              <Compare result={comparison!} onOpenPlan={openIn(plan)} onOpenDiff={openIn(diff)} />
            ) : (
              <>
                <div className="graph">
                  <Graph doc={doc} layer={effectiveView} topics={topics!} grouping={grouping} onGrouping={setGrouping} selected={selected} traced={traced} status={status} onSelect={setSelected} />
                </div>
                <aside className="side">
                  {selectedEl ? <ElementDetails doc={doc} el={selectedEl} status={status?.get(selectedEl.id)} onJump={jump} /> : <DocDetails doc={doc} />}
                </aside>
              </>
            )}
          </main>
        </>
      )}
    </div>
  );
}
