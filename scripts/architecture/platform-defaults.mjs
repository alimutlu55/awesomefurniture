// No platform default: a caller that leaves an argument out must not get the public app's configuration.
//
// Reports each parameter default, destructuring default and right side of `??`, `??=`, `||` or `||=` that refers to
// the platform's catalog, items, ports or studio, called or named (`||` falls back just as `??` does). The caller holds the business's: pass it in.
//
// The rule covers the folders in PLATFORM_DEFAULT_FOLDERS. B70 starts it with src/infrastructure/ and src/app/;
// B78 adds src/domain/ and src/application/, and B79 adds src/presentation/.
import ts from 'typescript';
import { lineAt, walk } from './source.mjs';

export const PLATFORM_DEFAULT_FOLDERS = ['src/infrastructure/', 'src/app/'];

export const PLATFORM_NAMES = new Set([
  'activeCatalog', 'platformCatalog', 'platformKnownItems', 'defaultCatalogPort', 'defaultFeaturesPort',
  'PLATFORM_STUDIO', 'decorCatalog',
]);

const FALLBACK_OPERATORS = new Set([
  ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.QuestionQuestionEqualsToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.BarBarEqualsToken,
]);

function defaultedExpression(node) {
  if ((ts.isParameter(node) || ts.isBindingElement(node)) && node.initializer) return node.initializer;
  if (ts.isBinaryExpression(node) && FALLBACK_OPERATORS.has(node.operatorToken.kind)) return node.right;
  return undefined;
}

function platformNames(expression) {
  const names = [];
  walk(expression, node => {
    if (ts.isIdentifier(node) && PLATFORM_NAMES.has(node.text) && !names.includes(node.text)) names.push(node.text);
  });
  return names;
}

export function platformDefaultIssues(source, folders = PLATFORM_DEFAULT_FOLDERS) {
  const issues = [];
  if (!folders.some(folder => source.fileName.startsWith(folder))) return issues;
  walk(source, node => {
    const expression = defaultedExpression(node);
    if (!expression) return;
    const line = lineAt(source, expression.getStart(source));
    for (const name of platformNames(expression)) {
      issues.push(`${source.fileName}:${line} defaults to the platform's ${name}. Pass it in: the caller holds the business's.`);
    }
  });
  return [...new Set(issues)];
}
