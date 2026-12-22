import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { lineAt, walk } from './source.mjs';

// B20: a front style is data. Only its registry, the geometries and their drawings name a platform style or a geometry by
// its key, or read a style's numbers by field name; everything else asks madeStyle, styleGrips, styleOverlays,
// styleLabel and the geometry's own functions.
const WARDROBE = 'src/domain/wardrobe/';
const OWNERS = [
  /^src\/domain\/wardrobe\/front-styles\.ts$/, /^src\/domain\/wardrobe\/front-geometr(?:y|ies)[\w-]*\.ts$/,
  /^src\/presentation\/viewport\/front-[\w-]*3d\.ts$/, /^src\/presentation\/viewport\/front-style-geometry\.ts$/,
  /^src\/presentation\/editor\/front-style-art\.ts$/,
];
/** Data that points at a front style by its key, as a set points at its pieces: each finished style names the one its fronts
 * have. It may write the key in an entry; comparing one or reading a style's numbers is refused there as anywhere. */
const LISTS = [/^src\/domain\/furniture\/piece-styles\.ts$/];
/** Where a style or geometry key would be chosen: a property, a comparison with one of these fields, a call to these. */
const FIELDS = new Set(['style', 'geometry', 'fallback', 'frontStyle']);
const CALLS = new Set(['frontStyle', 'withFrontStyle', 'setFrontStyle', 'setLeafStyle', 'frontGeometry', 'madeStyle']);
const NUMBER_READERS = new Set(['frontNumber', 'frontChoice']);
const equality = new Set([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken]);

/** An entry's key as the registries write it, `key: 'shaker', name: '…'`: one pattern for styles and geometries. */
const KEY = /key: '([a-z][a-z-]*)', name: '/g;

/** The platform style keys (FRONT_STYLES) and geometry keys (FRONT_GEOMETRIES and its families), read from their files. */
export function frontStyleKeys() {
  const keys = (text) => [...text.matchAll(KEY)].map(m => m[1]);
  // FRONT_STYLES' entries only: the same file defines the overlays (full, half, inset), which are not style keys.
  const text = readFileSync(`${WARDROBE}front-styles.ts`, 'utf8'), from = text.indexOf('export const FRONT_STYLES = [');
  const styles = from < 0 ? [] : keys(text.slice(from, text.indexOf('] as const', from)));
  const geometries = readdirSync(WARDROBE).filter(f => /^front-geometries[\w-]*\.ts$/.test(f)).flatMap(f => keys(readFileSync(WARDROBE + f, 'utf8')));
  if (styles.length < 4 || geometries.length < 3) throw new Error('Could not read the front styles and geometries; update the patterns in front-styles.mjs.');
  return new Set([...styles, ...geometries]);
}

/** A list literal whose `.includes(x)` is asked of a style's field or key (`style.key`, `fronts.style`). */
function listTests(list) {
  const access = list.parent, call = access?.parent;
  if (!access || !ts.isPropertyAccessExpression(access) || access.name.text !== 'includes' || !call || !ts.isCallExpression(call)) return false;
  const tested = call.arguments[0];
  return !!tested && (FIELDS.has(fieldOf(tested) ?? '') || fieldOf(tested) === 'key');
}
const named = node => ts.isIdentifier(node) ? node.text : ts.isPropertyAccessExpression(node) ? node.name.text : undefined;
const fieldOf = node => ts.isPropertyAccessExpression(node) ? node.name.text
  : ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression) ? node.argumentExpression.text : undefined;

/** Where a source names a style or geometry key, or reads a style's numbers by name, outside the files that own them. */
export function frontStyleIssues(source, keys) {
  if (OWNERS.some(owner => owner.test(source.fileName))) return [];
  const mayList = LISTS.some(list => list.test(source.fileName)), issues = [], at = node => `${source.fileName}:${lineAt(source, node.getStart(source))}`;
  walk(source, node => {
    if (ts.isStringLiteralLike(node) && keys.has(node.text)) {
      const parent = node.parent;
      const chosen = (!mayList && ts.isPropertyAssignment(parent) && parent.initializer === node && FIELDS.has(parent.name.getText(source).replace(/['"]/g, '')))
        || (ts.isBinaryExpression(parent) && equality.has(parent.operatorToken.kind) && FIELDS.has(fieldOf(parent.left === node ? parent.right : parent.left) ?? ''))
        || (ts.isCallExpression(parent) && CALLS.has(named(parent.expression) ?? '') && parent.arguments.includes(node))
        // `case 'shaker':` in a `switch (style.geometry)`.
        || (ts.isCaseClause(parent) && FIELDS.has(fieldOf(parent.parent.parent.expression) ?? ''))
        // `['shaker', 'rail'].includes(style.key)`: a list of keys tested against a style's field.
        || (ts.isArrayLiteralExpression(parent) && listTests(parent));
      if (chosen) issues.push(`${at(node)}: names the front style or geometry '${node.text}'. Read it from the catalog or the registry (front-styles.ts, front-geometries.ts).`);
    }
    if (ts.isCallExpression(node) && NUMBER_READERS.has(named(node.expression) ?? '')) {
      issues.push(`${at(node)}: reads a style's numbers by name. Ask the geometry (front-geometries.ts: label, describe, fits) or draw it in its builder.`);
    }
    // `numbers.stileMm` or `numbers['stileMm']`: a field by its name (a loop over a geometry's fields is not).
    const byName = (ts.isPropertyAccessExpression(node) && !(ts.isCallExpression(node.parent) && node.parent.expression === node))
      || (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression));
    if (byName && fieldOf(node.expression) === 'numbers') {
      issues.push(`${at(node)}: reads a style's numbers by name. Ask the geometry (front-geometries.ts) or draw it in its builder.`);
    }
  });
  return issues;
}
