import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { check } from './check.js';

const example = (name) => JSON.parse(readFileSync(new URL(`../examples/${name}`, import.meta.url), 'utf8'));

const base = () => ({
  version: 'changemap/v1',
  title: 'Test',
  source: { kind: 'plan', repos: ['app'] },
  elements: [
    { id: 'f-new', layer: 'functional', kind: 'feature', name: 'New', change: 'added', note: 'new' },
    { id: 'f-old', layer: 'functional', kind: 'feature', name: 'Old', change: 'unchanged' },
  ],
  links: [{ from: 'f-new', to: 'f-old', kind: 'dependsOn' }],
});

describe('check', () => {
  it('accepts the examples', () => {
    expect(check(example('givehub.plan.json'))).toEqual([]);
    expect(check(example('givehub.diff.json'))).toEqual([]);
  });

  it('accepts a minimal changemap', () => {
    expect(check(base())).toEqual([]);
  });

  it('rejects a dangling link', () => {
    const doc = base();
    doc.links.push({ from: 'f-new', to: 'f-gone', kind: 'dependsOn' });
    expect(check(doc)).toEqual(['link f-new -dependsOn-> f-gone: no element "f-gone"']);
  });

  it('rejects an unchanged element that touches no change', () => {
    const doc = base();
    doc.elements.push({ id: 'f-far', layer: 'functional', kind: 'feature', name: 'Far', change: 'unchanged' });
    doc.links.push({ from: 'f-old', to: 'f-far', kind: 'dependsOn' });
    expect(check(doc)).toEqual([expect.stringContaining('"f-far" is not linked to a changed element')]);
  });

  it('rejects a kind of another layer', () => {
    const doc = base();
    doc.elements[0].kind = 'table';
    expect(check(doc).join()).toContain('must be equal to one of the allowed values');
  });

  it('needs a note on changed elements', () => {
    const doc = base();
    delete doc.elements[0].note;
    expect(check(doc).join()).toContain("must have required property 'note'");
  });

  it('needs a replacedBy link for a replaced element', () => {
    const doc = base();
    doc.elements[1] = { ...doc.elements[1], change: 'replaced', note: 'gone' };
    expect(check(doc)).toEqual(['replaced element "f-old" needs a replacedBy link to what replaces it']);
    doc.links.push({ from: 'f-old', to: 'f-new', kind: 'replacedBy' });
    expect(check(doc)).toEqual([]);
  });

  it('rejects duplicate ids', () => {
    const doc = base();
    doc.elements.push({ ...doc.elements[0] });
    expect(check(doc)).toEqual(['element id "f-new" is used twice']);
  });
});
