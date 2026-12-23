// No platform default: a caller that leaves an argument out must not get the public app's configuration.
//
// Reports each parameter default, destructuring default and right side of `??`, `??=`, `||` or `||=` that refers to
// the platform's catalog, items or ports, called or named (`||` falls back just as `??` does). The caller holds the business's: pass it in.
//
// A function that defines a platform name (the memoized platformCatalog, platformKnownItems, platformStudio) is the framework, not a
// forgetful caller: a fallback in its own body is not reported, in the file PLATFORM_DEFINITIONS ties it to only.
//
// No catalog fallback (B87): a lookup on the items passed (`.get(<collection>, id)`) is never followed by `??`, `||` or a
// ternary that names a registry (REGISTRY_NAMES): the id lookups read the items they are given and nothing after them.
//
// The rule covers the folders in PLATFORM_DEFAULT_FOLDERS: every layer under src/ (B70 started it with src/infrastructure/
// and src/app/, B78 added src/domain/ and src/application/, B79 src/presentation/). src/domain/catalog/ is checked like the rest:
// its memoized platformCatalog is a definition, not a default. kitchenPreset is reported too (B78): as a
// default it hands the platform's kitchen presets.
import ts from 'typescript';
import { lineAt, walk } from './source.mjs';

export const PLATFORM_DEFAULT_FOLDERS = ['src/'];

export const PLATFORM_NAMES = new Set([
  'platformCatalog', 'platformKnownItems', 'platformStudio',
  'decorCatalog', 'kitchenPreset',
]);

/** The registries an id lookup once fell back to when nothing was installed (B87). */
export const REGISTRY_NAMES = new Set([
  'HANDLES', 'HINGES', 'FRONT_STYLES', 'HANDLE_FINISH_DEFS', 'ACCESSORY_FINISH_CATALOG', 'decorCatalog', 'PIECE_PRESETS',
]);

/** The definitions whose own bodies may fall back to the platform, each tied to the file that defines it: the memoized
 * platform names. The same name defined anywhere else is checked like any function. */
export const PLATFORM_DEFINITIONS = Object.freeze({
  platformCatalog: 'src/setup/domain/platform-catalog.ts',
  platformKnownItems: 'src/catalogue/domain/known-items.ts',
  platformStudio: 'src/catalogue/domain/studio-context.ts',
});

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

/** Whether `node` lies in the body of one of PLATFORM_DEFINITIONS, in the file that defines it. */
function inDefinition(node, fileName) {
  for (let at = node.parent; at; at = at.parent) {
    const name = definedName(at);
    if (name && Object.hasOwn(PLATFORM_DEFINITIONS, name) && PLATFORM_DEFINITIONS[name] === fileName) return true;
  }
  return false;
}

/** Whether `node` holds a lookup on the items passed: a `.get(<collection>, id)` call. */
function hasItemLookup(node) {
  let found = false;
  walk(node, at => {
    if (ts.isCallExpression(at) && at.arguments.length === 2 && ts.isPropertyAccessExpression(at.expression) && at.expression.name.text === 'get') found = true;
  });
  return found;
}

function registryNames(node) {
  const names = [];
  walk(node, at => { if (ts.isIdentifier(at) && REGISTRY_NAMES.has(at.text) && !names.includes(at.text)) names.push(at.text); });
  return names;
}

/** The registry a lookup falls back to: `lookup ?? REGISTRY…`, `lookup || REGISTRY…`, or a ternary with a lookup in one
 * branch and a registry in the other. */
function registryFallback(node) {
  if (ts.isBinaryExpression(node) && FALLBACK_OPERATORS.has(node.operatorToken.kind) && hasItemLookup(node.left)) return registryNames(node.right);
  if (ts.isConditionalExpression(node)) {
    if (hasItemLookup(node.whenTrue)) return registryNames(node.whenFalse);
    if (hasItemLookup(node.whenFalse)) return registryNames(node.whenTrue);
  }
  return [];
}

export function platformDefaultIssues(source, folders = PLATFORM_DEFAULT_FOLDERS) {
  const issues = [];
  if (!folders.some(folder => source.fileName.startsWith(folder))) return issues;
  walk(source, node => {
    for (const name of registryFallback(node)) {
      issues.push(`${source.fileName}:${lineAt(source, node.getStart(source))} falls back to the registry's ${name} after an item lookup. The lookup's answer is the catalog's (B87): no fallback.`);
    }
    const expression = defaultedExpression(node);
    if (expression && inDefinition(node, source.fileName)) return;
    if (!expression) return;
    const line = lineAt(source, expression.getStart(source));
    for (const name of platformNames(expression)) {
      issues.push(`${source.fileName}:${line} defaults to the platform's ${name}. Pass it in: the caller holds the business's.`);
    }
  });
  return [...new Set(issues)];
}
