import { summarize, LAYERS } from '../../core/model.js';
import { LAYER_LABEL, LINK_WORDS, type Changemap, type CompareStatus, type Element, type Layer } from './types';

interface ElementProps {
  doc: Changemap;
  el: Element;
  status?: CompareStatus;
  onJump: (id: string) => void;
}

const STATUS_TEXT: Record<CompareStatus, string> = {
  planned: 'Built as planned.',
  unplanned: 'Built, but the plan does not mention it.',
  differs: 'In the plan too, with a different kind of change.',
};

export function ElementDetails({ doc, el, status, onJump }: ElementProps) {
  const byId = new Map(doc.elements.map((e) => [e.id, e]));
  const related = doc.links
    .filter((l) => l.from === el.id || l.to === el.id)
    .map((l) => {
      const outgoing = l.from === el.id;
      return { link: l, peer: byId.get(outgoing ? l.to : l.from)!, words: LINK_WORDS[l.kind][outgoing ? 0 : 1] };
    });
  const groups = LAYERS.map((layer) => [layer, related.filter((r) => r.peer.layer === layer)] as const).filter(([, r]) => r.length);

  return (
    <div className="details">
      <div className="details-kind">
        {LAYER_LABEL[el.layer]} · {el.kind}
        {el.repo && ` · ${el.repo}`}
      </div>
      <h2 className={el.change === 'removed' ? 'struck' : ''}>{el.name}</h2>
      <span className={`badge change-${el.change}`}>{el.change}</span>
      {status && <p className={`status-note status-${status}`}>{STATUS_TEXT[status]}</p>}
      {el.note && <p>{el.note}</p>}
      {el.before && (
        <>
          <h3>Before</h3>
          <pre className="snippet before">{el.before}</pre>
        </>
      )}
      {el.after && (
        <>
          <h3>After</h3>
          <pre className="snippet after">{el.after}</pre>
        </>
      )}
      {groups.map(([layer, rows]) => (
        <section key={layer}>
          <h3>{LAYER_LABEL[layer as Layer]}</h3>
          <ul className="links">
            {rows.map(({ link, peer, words }) => (
              <li key={`${link.from}-${link.kind}-${link.to}`}>
                <span className="link-words">
                  {words}
                  {link.change && link.change !== 'unchanged' && <span className={`badge change-${link.change}`}>{link.change}</span>}
                </span>
                <button className={`peer change-${peer.change}`} onClick={() => onJump(peer.id)}>
                  {peer.name}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function DocDetails({ doc }: { doc: Changemap }) {
  const summary = summarize(doc) as Record<Layer, Array<{ kind: string } & Record<string, number>>>;
  const counts = (row: Record<string, number>) =>
    (['added', 'modified', 'removed', 'replaced'] as const)
      .filter((c) => row[c])
      .map((c) => (
        <span key={c} className={`count change-${c}`}>
          {row[c]} {c}
        </span>
      ));

  return (
    <div className="details">
      <div className="details-kind">
        {doc.source.kind === 'plan' ? 'Plan' : 'Diff'} · {doc.source.repos.join(', ')}
        {doc.source.ref && ` · ${doc.source.ref}`}
      </div>
      <h2>{doc.title}</h2>
      {doc.summary && <p>{doc.summary}</p>}
      {(LAYERS as Layer[]).map((layer) => (
        <section key={layer}>
          <h3>{LAYER_LABEL[layer]}</h3>
          {summary[layer].length === 0 ? (
            <p className="muted">No changes.</p>
          ) : (
            <table className="summary">
              <tbody>
                {summary[layer].map((row) => (
                  <tr key={row.kind}>
                    <th>{row.kind}</th>
                    <td>{counts(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ))}
      {!!doc.risks?.length && (
        <section>
          <h3>Risks</h3>
          <ul className="plain">
            {doc.risks.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>
      )}
      {!!doc.openQuestions?.length && (
        <section>
          <h3>Open questions</h3>
          <ul className="plain">
            {doc.openQuestions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </section>
      )}
      <p className="muted hint">Click an element to trace it: its direct links, what contains or runs it, and what it holds stay; everything else fades.</p>
    </div>
  );
}
