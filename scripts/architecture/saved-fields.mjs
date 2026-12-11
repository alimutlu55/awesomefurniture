import ts from 'typescript';
import { callsNamed, lineAt, walk } from './source.mjs';

/**
 * B91's rule: a reader that uses a parameter's saved field without its fallback (a `savedField(...)` call anywhere but a
 * parameter definition's own `saved`) belongs to an entry that declares `unsaved`. Such a reader treats "nothing saved"
 * as its own rule (a grille's switch, a panel's board), so the business's "unsaved" is what keeps the rule, and a stated
 * number is always written. A new reader of an entry without `unsaved` would read a stated default differently from an
 * absent one, which a complete profile cannot express.
 */

const fieldOf = node => node.arguments[0] && ts.isStringLiteralLike(node.arguments[0]) ? node.arguments[0].text : undefined;
const propertyNamed = (object, name) => object.properties.find(property =>
  ts.isPropertyAssignment(property) && ts.isIdentifier(property.name) && property.name.text === name);
const isDefinitionObject = node => ts.isObjectLiteralExpression(node) && callsNamed(node.parent, 'defineParameter');

/** @param {Map<string, ts.SourceFile>} sourcesByFile */
export function savedFieldIssues(sourcesByFile) {
  const readers = [], entries = [];
  for (const source of sourcesByFile.values()) {
    // Consts initialized with a savedField call, by name: a definition's `saved` may read the field through one.
    const consts = new Map();
    walk(source, node => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && callsNamed(node.initializer, 'savedField')) {
        const field = fieldOf(node.initializer);
        if (field) consts.set(node.name.text, field);
      }
    });
    walk(source, node => {
      if (callsNamed(node, 'savedField')) {
        const field = fieldOf(node), parent = node.parent;
        const direct = ts.isPropertyAssignment(parent) && ts.isIdentifier(parent.name) && parent.name.text === 'saved' && isDefinitionObject(parent.parent);
        if (field && !direct) readers.push({ field, at: `${source.fileName}:${lineAt(source, node.getStart(source))}` });
      }
      if (isDefinitionObject(node)) {
        const saved = propertyNamed(node, 'saved'), key = propertyNamed(node, 'key');
        if (!saved) return;
        const fields = new Set();
        walk(saved.initializer, inner => {
          if (callsNamed(inner, 'savedField') && fieldOf(inner)) fields.add(fieldOf(inner));
          if (ts.isIdentifier(inner) && consts.has(inner.text)) fields.add(consts.get(inner.text));
        });
        const name = key && ts.isStringLiteralLike(key.initializer) ? key.initializer.text : `${source.fileName}:${lineAt(source, node.getStart(source))}`;
        entries.push({ name, fields, unsaved: !!propertyNamed(node, 'unsaved') });
      }
    });
  }
  return readers.flatMap(({ field, at }) => {
    const owners = entries.filter(entry => entry.fields.has(field));
    if (!owners.length) return [`${at} reads the saved field ${field} without its fallback, and no parameter saves it there. Read it through its parameter (saved ?? fallback).`];
    const missing = owners.filter(entry => !entry.unsaved).map(entry => entry.name);
    return missing.length ? [`${at} reads the saved field ${field} without its fallback: its parameter ${missing.join(', ')} must declare unsaved (B91), or read it through saved ?? fallback.`] : [];
  });
}
