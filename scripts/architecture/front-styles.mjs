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
/** Where a style or geometry key would be chosen: a property, a comparison with one of these fields, a call to these. */
const FIELDS = new Set(['style', 'geometry', 'fallback', 'frontStyle']);
const CALLS = new Set(['frontStyle', 'withFrontStyle', 'setFrontStyle', 'setLeafStyle', 'frontGeometry', 'madeStyle']);
const NUMBER_READERS = new Set(['frontNumber', 'frontChoice']);
const equality = new Set([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken]);

/** The platform style keys (FRONT_STYLES) and geometry keys (FRONT_GEOMETRIES and its families), read from their files. */
export function frontStyleKeys() {
  const styles = [...readFileSync(`${WARDROBE}front-styles.ts`, 'utf8').matchAll(/\{ key: '([a-z]+)', name: '/g)].map(m => m[1]);
  const geometries = readdirSync(WARDROBE).filter(f => /^front-geometries[\w-]*\.ts$/.test(f))
    .flatMap(f => [...readFileSync(WARDROBE + f, 'utf8').matchAll(/key: '([a-z-]+)', name: '/g)].map(m => m[1]));
  if (styles.length < 4 || geometries.length < 3) throw new Error('Could not read the front styles and geometries; update the patterns in front-styles.mjs.');
  return new Set([...styles, ...geometries]);
}

const named = node => ts.isIdentifier(node) ? node.text : ts.isPropertyAccessExpression(node) ? node.name.text : undefined;
const fieldOf = node => ts.isPropertyAccessExpression(node) ? node.name.text
  : ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression) ? node.argumentExpression.text : undefined;

/** Where a source names a style or geometry key, or reads a style's numbers by name, outside the files that own them. */
export function frontStyleIssues(source, keys) {
  if (OWNERS.some(owner => owner.test(source.fileName))) return [];
  const issues = [], at = node => `${source.fileName}:${lineAt(source, node.getStart(source))}`;
  walk(source, node => {
    if (ts.isStringLiteralLike(node) && keys.has(node.text)) {
      const parent = node.parent;
      const chosen = (ts.isPropertyAssignment(parent) && parent.initializer === node && FIELDS.has(parent.name.getText(source).replace(/['"]/g, '')))
        || (ts.isBinaryExpression(parent) && equality.has(parent.operatorToken.kind) && FIELDS.has(fieldOf(parent.left === node ? parent.right : parent.left) ?? ''))
        || (ts.isCallExpression(parent) && CALLS.has(named(parent.expression) ?? '') && parent.arguments.includes(node));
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
