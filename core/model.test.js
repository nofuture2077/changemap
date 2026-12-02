import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compare, summarize, topics, trace } from './model.js';

const example = (name) => JSON.parse(readFileSync(new URL(`../examples/${name}`, import.meta.url), 'utf8'));
const plan = example('givehub.plan.json');
const diff = example('givehub.diff.json');

describe('trace', () => {
  it('reaches from a feature down to the process that runs it', () => {
    const ids = trace(diff, 'f-connect');
    expect(ids.has('m-connect-settings')).toBe(true); // neighbour
    expect(ids.has('f-bp-alerts')).toBe(true); // neighbour, depends on it
    expect(ids.has('m-givehub')).toBe(true); // provides GET /givehub/get
    expect(ids.has('s-server')).toBe(true); // contains that module
    expect(ids.has('r-server')).toBe(true); // runs that service
    expect(ids.has('a-chat')).toBe(true); // contains the settings page
    expect(ids.has('m-overlay-model')).toBe(false); // in the same service, but unrelated
  });

  it('reaches from a process to what it runs and the features of that', () => {
    const ids = trace(diff, 'r-server');
    expect(ids.has('j-poller')).toBe(true); // process → service → module → job
    expect(ids.has('f-bp-alerts')).toBe(true); // realized by the job
    expect(ids.has('f-goals-block')).toBe(true); // realized by overlay-model
    expect(ids.has('m-connect-settings')).toBe(false); // chat app, other process
  });
});

describe('summarize', () => {
  it('counts changes per layer and kind', () => {
    const s = summarize(diff);
    expect(s.functional).toEqual([{ kind: 'feature', added: 3, modified: 3, removed: 0, replaced: 0 }]);
    expect(s.runtime).toEqual([{ kind: 'process', added: 0, modified: 1, removed: 0, replaced: 0 }]);
    expect(s.technical.find((r) => r.kind === 'http')).toEqual({ kind: 'http', added: 2, modified: 0, removed: 0, replaced: 0 });
  });
});

describe('compare', () => {
  it('finds what was planned but not built and built but not planned', () => {
    const r = compare(plan, diff);
    expect(r.missing.map((e) => e.name).sort()).toEqual(['src/components/alerts/alertplayer.tsx', 'src/pages/Chat.page.tsx']);
    expect(r.unplanned.map((e) => e.name).sort()).toEqual([
      'src/commons/config.tsx',
      'src/components/overlay/DonorBoard.tsx',
      'src/components/settings/alerts',
      'src/components/settings/chat/ChatEventsSettings.tsx',
      'src/modules/donation/givehub-model.js',
    ]);
    expect(r.differs).toEqual([]);
    expect(r.status.get('m-donorboard')).toBe('unplanned');
    expect(r.status.get('f-connect')).toBe('planned');
  });

  it('reports a different kind of change', () => {
    const changed = structuredClone(diff);
    changed.elements.find((e) => e.id === 'f-goals-block').change = 'added';
    const r = compare(plan, changed);
    expect(r.differs.map((d) => [d.plan.change, d.diff.change])).toEqual([['modified', 'added']]);
  });
});

describe('topics', () => {
  it('splits a change into the parts that belong together', () => {
    const { topics: list, of } = topics(diff);
    // The four overlay blocks share their modules, so they are one topic
    expect(list.map((t) => t.features)).toEqual([
      ['f-connect'],
      ['f-bp-alerts'],
      ['f-donor-board', 'f-charity-block', 'f-donation-block', 'f-goals-block'],
    ]);
    const [connect, alerts, overlay] = list.map((t) => t.id);
    expect(of.get('h-set')).toBe(connect);
    expect(of.get('j-poller')).toBe(alerts);
    expect(of.get('f-event-list')).toBe(alerts); // unchanged neighbour, joins its nearest topic
    expect(of.get('m-donorboard')).toBe(overlay);
    expect(of.get('a-overlay')).toBe(overlay); // holds only overlay parts
    expect(of.get('m-givehub')).toBe('shared'); // as close to connecting as to alerts
    expect(of.get('s-server')).toBe('shared'); // holds parts of several topics
    expect(of.get('r-server')).toBe('shared');
  });
});
