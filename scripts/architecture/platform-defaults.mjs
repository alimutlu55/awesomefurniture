// No platform default: a caller that leaves an argument out must not get the public app's configuration.
//
// Reports each parameter default, destructuring default and right side of `??`, `??=`, `||` or `||=` that refers to
// the platform's catalog, items, ports or studio, called or named (`||` falls back just as `??` does). The caller holds the business's: pass it in.
//
// A function that defines a platform name (the memoized activeCatalog, defaultCatalogPort, platformKnownItems...) or one
// of the id lookups that read the installed items and fall back to the platform's when nothing is installed (B19:
// knownDecors, findDecor) is the framework, not a forgetful caller: a fallback in its own body is not reported.
//
// The rule covers the folders in PLATFORM_DEFAULT_FOLDERS. B70 starts it with src/infrastructure/ and src/app/;
// B78 adds src/domain/ and src/application/, and B79 adds src/presentation/. src/domain/catalog/ is checked like the rest:
// its singletons (activeCatalog, platformCatalog) are definitions, not defaults. kitchenPreset is reported too (B78): as a
// default it hands the platform's kitchen presets.
import ts from 'typescript';
import { lineAt, walk } from './source.mjs';

export const PLATFORM_DEFAULT_FOLDERS = ['src/infrastructure/', 'src/app/', 'src/domain/', 'src/application/'];

export const PLATFORM_NAMES = new Set([
  'activeCatalog', 'platformCatalog', 'platformKnownItems', 'defaultCatalogPort', 'defaultFeaturesPort',
  'PLATFORM_STUDIO', 'decorCatalog', 'kitchenPreset',
]);

export const PLATFORM_LOOKUPS = new Set(['knownDecors', 'findDecor']);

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

function definedName(node) {
  if (ts.isFunctionDeclaration(node) && node.name) return node.name.text;
  if ((ts.isArrowFunction(node) || ts.isFunctionExpression(node)) && ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name)) {
    return node.parent.name.text;
  }
  return undefined;
}

/** Whether `node` lies in the body of a function that defines a platform name or a B19 lookup. */
function inDefinition(node) {
  for (let at = node.parent; at; at = at.parent) {
    const name = definedName(at);
    if (name && (PLATFORM_NAMES.has(name) || PLATFORM_LOOKUPS.has(name))) return true;
  }
  return false;
}

export function platformDefaultIssues(source, folders = PLATFORM_DEFAULT_FOLDERS) {
  const issues = [];
  if (!folders.some(folder => source.fileName.startsWith(folder))) return issues;
  walk(source, node => {
    const expression = defaultedExpression(node);
    if (expression && inDefinition(node)) return;
    if (!expression) return;
    const line = lineAt(source, expression.getStart(source));
    for (const name of platformNames(expression)) {
      issues.push(`${source.fileName}:${line} defaults to the platform's ${name}. Pass it in: the caller holds the business's.`);
    }
  });
  return [...new Set(issues)];
}
