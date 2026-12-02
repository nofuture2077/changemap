import Ajv2020 from 'ajv/dist/2020.js';
import schema from '../schema/changemap.schema.json' with { type: 'json' };

const validateSchema = new Ajv2020({ allErrors: true, strict: false }).compile(schema);

/**
 * Checks a changemap against the schema and the rules a schema cannot express.
 * @param {unknown} doc parsed JSON
 * @returns {string[]} problems, empty when the changemap is valid
 */
export function check(doc) {
  if (!validateSchema(doc)) {
    return validateSchema.errors.map((e) => `${e.instancePath || '/'} ${e.message}`);
  }
  const problems = [];
  const byId = new Map();
  for (const el of doc.elements) {
    if (byId.has(el.id)) problems.push(`element id "${el.id}" is used twice`);
    byId.set(el.id, el);
  }
  for (const link of doc.links) {
    for (const end of [link.from, link.to]) {
      if (!byId.has(end)) problems.push(`link ${link.from} -${link.kind}-> ${link.to}: no element "${end}"`);
    }
    if (link.from === link.to) problems.push(`link ${link.from} -${link.kind}-> itself`);
  }
  if (problems.length) return problems;

  const touchesChange = new Set();
  for (const link of doc.links) {
    const from = byId.get(link.from);
    const to = byId.get(link.to);
    if (from.change !== 'unchanged') touchesChange.add(to.id);
    if (to.change !== 'unchanged') touchesChange.add(from.id);
  }
  for (const el of doc.elements) {
    if (el.change === 'unchanged' && !touchesChange.has(el.id)) {
      problems.push(`unchanged element "${el.id}" is not linked to a changed element (only direct neighbours belong in a changemap)`);
    }
    if (el.change === 'replaced' && !doc.links.some((l) => l.kind === 'replacedBy' && l.from === el.id)) {
      problems.push(`replaced element "${el.id}" needs a replacedBy link to what replaces it`);
    }
  }
  if (!doc.elements.some((el) => el.change !== 'unchanged')) problems.push('no element changes');
  return problems;
}
