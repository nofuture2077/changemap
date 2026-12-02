export type Layer = 'functional' | 'technical' | 'runtime';
export type Change = 'added' | 'modified' | 'removed' | 'replaced' | 'unchanged';
export type LinkKind = 'dependsOn' | 'realizedBy' | 'contains' | 'provides' | 'consumes' | 'stores' | 'runs' | 'replacedBy';

export interface Element {
  id: string;
  layer: Layer;
  kind: string;
  name: string;
  change: Change;
  repo?: string;
  note?: string;
  before?: string;
  after?: string;
}

export interface Link {
  from: string;
  to: string;
  kind: LinkKind;
  change?: 'added' | 'removed' | 'unchanged';
}

export interface Changemap {
  version: 'changemap/v1';
  title: string;
  summary?: string;
  source: { kind: 'plan' | 'diff'; repos: string[]; ref?: string };
  elements: Element[];
  links: Link[];
  risks?: string[];
  openQuestions?: string[];
}

export interface Loaded {
  name: string;
  // null when the file is not valid; problems says why
  doc: Changemap | null;
  problems: string[];
}

export type CompareStatus = 'planned' | 'unplanned' | 'differs';

export const LAYER_LABEL: Record<Layer, string> = {
  functional: 'Functional',
  technical: 'Technical',
  runtime: 'Runtime',
};

/** How a link reads from each end. */
export const LINK_WORDS: Record<LinkKind, [string, string]> = {
  dependsOn: ['depends on', 'needed by'],
  realizedBy: ['realized by', 'realizes'],
  contains: ['contains', 'part of'],
  provides: ['provides', 'provided by'],
  consumes: ['uses', 'used by'],
  stores: ['stores in', 'stores data of'],
  runs: ['runs', 'runs in'],
  replacedBy: ['replaced by', 'replaces'],
};

/** Connected parts of a change (see topics() in core/model.js) */
export interface Topics {
  topics: Array<{ id: string; name: string; features: string[] }>;
  /** element id → topic id, or 'shared' */
  of: Map<string, string>;
}
