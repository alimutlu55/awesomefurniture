import { posix } from 'node:path';
import ts from 'typescript';
import { callsNamed, lineAt, walk } from './source.mjs';


function hasValueBindings(namedBindings) {
  return !namedBindings || (!ts.isNamedImports(namedBindings) && !ts.isNamedExports(namedBindings)) ||
    namedBindings.elements.length === 0 || namedBindings.elements.some(element => !element.isTypeOnly);
}

/** The modules a file names: its imports, those inside a function or a type, and the types its JSDoc takes from a file. */
export function moduleReferences(source, onComputedImport) {
  const references = [];
  const add = (specifier, value) => references.push({ specifier: specifier.text, value });
  const read = node => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause;
      add(node.moduleSpecifier, !clause || (!clause.isTypeOnly && (!!clause.name || hasValueBindings(clause.namedBindings))));
    }
    if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      add(node.moduleSpecifier, !node.isTypeOnly && hasValueBindings(node.exportClause));
    }
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference) &&
        node.moduleReference.expression && ts.isStringLiteral(node.moduleReference.expression)) {
      add(node.moduleReference.expression, !node.isTypeOnly);
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      add(node.argument.literal, false);
    }
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      const argument = node.arguments[0];
      if (argument && ts.isStringLiteralLike(argument)) add(argument, true);
      else onComputedImport();
    }
    if (ts.isJSDocImportTag(node) && ts.isStringLiteral(node.moduleSpecifier)) add(node.moduleSpecifier, false);
    for (const doc of node.jsDoc ?? []) walk(doc, read);
  };
  walk(source, read);
  return references;
}

/** What made a catalog shared state, removed by B87: a runtime builds its catalog from its profile where it starts and passes
 * it down. Any of these names in src/ is refused. */
const REMOVED_STATE = new Set(['installCatalog', 'activeCatalog', 'installedCatalogSource', 'installedItems', 'useInstalledItems',
  'whileAnswering', 'whileResolving', 'CodecScope']);
const REMOVED_MODULES = /(^|\/)(active-catalog|installed-items)(\.ts)?$/;
/** Types and calls that hold a catalog or its items. */
const CATALOG_TYPE = /\b(Catalog|CatalogForStudio|KnownItems|StudioContext|CatalogSource|SpecOffer|PageCatalog)\b/;
const CATALOG_CALLS = new Set(['catalogFromSource', 'resolveCatalog', 'knownItems', 'studioContext', 'specOffer', 'createSpecOffer', 'readPageCatalog']);
/**
 * Module scopes that hold a catalog on purpose, each the start of its own runtime or a constant:
 * the editor page's entry keeps the catalog it resolved from the page, for its start-up error page and analytics;
 * a design worker's module is the worker's runtime (it resolves its catalog from the page's source, its first message);
 * a worker client keeps the source its one worker was started with, and starts another worker on another source;
 * the registries' own catalog is the same for every studio (tests and build scripts read it, no studio does).
 */
export const CATALOG_STATE_FILES = new Set([
  'src/app/editor.ts',
  'src/planner/presentation/planner-worker.ts', 'src/spec/presentation/spec-worker.ts',
  'src/planner/presentation/planner-worker-client.ts', 'src/spec/presentation/spec-worker-client.ts',
  'src/setup/domain/platform-catalog.ts', 'src/catalogue/domain/known-items.ts',
]);

const mentionsCatalog = (declaration, source) => {
  if (declaration.type && CATALOG_TYPE.test(declaration.type.getText(source))) return true;
  let found = false;
  if (declaration.initializer) walk(declaration.initializer, node => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && CATALOG_CALLS.has(node.expression.text)) found = true;
  });
  return found;
};

/**
 * B87: no catalog is shared state. In src/: none of the removed names or modules of the installed catalog, and no
 * module-level `let` or `var` that holds a catalog, its items, its port or its source (outside CATALOG_STATE_FILES).
 */
export function catalogStateIssues(source) {
  const file = source.fileName, issues = [];
  if (!file.startsWith('src/')) return issues;
  const add = (node, fix) => issues.push(`${file}:${lineAt(source, node.getStart(source))} ${fix}`);
  walk(source, node => {
    if (ts.isIdentifier(node) && REMOVED_STATE.has(node.text)) {
      add(node, `${node.text}: there is no installed catalog. Build the catalog where the runtime starts and pass it, or its items, as a parameter (B87).`);
    }
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier) &&
        REMOVED_MODULES.test(node.moduleSpecifier.text)) {
      add(node, `${node.moduleSpecifier.text}: the installed catalog was removed (B87).`);
    }
  });
  if (CATALOG_STATE_FILES.has(file)) return issues;
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement) || (statement.declarationList.flags & ts.NodeFlags.Const)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (mentionsCatalog(declaration, source)) {
        add(declaration, 'A catalog kept in module state. Pass it from where the runtime starts (B87).');
      }
    }
  }
  return issues;
}
