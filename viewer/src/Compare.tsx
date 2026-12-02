import { LAYER_LABEL, type Element } from './types';

interface Props {
  result: { missing: Element[]; unplanned: Element[]; differs: Array<{ plan: Element; diff: Element }>; matched: number };
  onOpenPlan: (id: string) => void;
  onOpenDiff: (id: string) => void;
}

function Row({ el, extra, onClick }: { el: Element; extra?: string; onClick: () => void }) {
  return (
    <li>
      <button className="compare-row" onClick={onClick}>
        <span className="details-kind">
          {LAYER_LABEL[el.layer]} · {el.kind}
        </span>
        <span className="compare-name">{el.name}</span>
        <span className={`badge change-${el.change}`}>{extra ?? el.change}</span>
      </button>
    </li>
  );
}

export function Compare({ result, onOpenPlan, onOpenDiff }: Props) {
  const { missing, unplanned, differs, matched } = result;
  return (
    <div className="compare">
      <p className="compare-lead">
        <strong>{matched}</strong> changes were built as planned. Elements are matched by level, kind and name, so a renamed element shows up as both
        missing and unplanned.
      </p>
      <div className="compare-cols">
        <section>
          <h3>Planned, not built ({missing.length})</h3>
          {missing.length === 0 ? <p className="muted">Everything planned was built.</p> : null}
          <ul className="plain">
            {missing.map((el) => (
              <Row key={el.id} el={el} onClick={() => onOpenPlan(el.id)} />
            ))}
          </ul>
        </section>
        <section>
          <h3>Built, not planned ({unplanned.length})</h3>
          {unplanned.length === 0 ? <p className="muted">Nothing beyond the plan.</p> : null}
          <ul className="plain">
            {unplanned.map((el) => (
              <Row key={el.id} el={el} onClick={() => onOpenDiff(el.id)} />
            ))}
          </ul>
        </section>
        <section>
          <h3>Built differently ({differs.length})</h3>
          {differs.length === 0 ? <p className="muted">No differences.</p> : null}
          <ul className="plain">
            {differs.map(({ plan, diff }) => (
              <Row key={diff.id} el={diff} extra={`${plan.change} → ${diff.change}`} onClick={() => onOpenDiff(diff.id)} />
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
