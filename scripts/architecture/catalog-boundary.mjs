import { posix } from 'node:path';
import ts from 'typescript';
import { callsNamed, lineAt, walk } from './source.mjs';

const worker = 'src/app/worker.ts';
const activeCatalog = 'src/domain/catalog/active-catalog.ts';

function hasValueBindings(namedBindings) {
  return !namedBindings || (!ts.isNamedImports(namedBindings) && !ts.isNamedExports(namedBindings)) ||
    namedBindings.elements.length === 0 || namedBindings.elements.some(element => !element.isTypeOnly);
}

export function moduleReferences(source, onComputedImport) {
  const references = [];
  const add = (specifier, value) => references.push({ specifier: specifier.text, value });
  walk(source, node => {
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
  });
  return references;
}

/** The folders that may read the active catalog: the app installs it and hands it on, and the catalog defines it. */
export const ACTIVE_CATALOG_FOLDERS = ['src/app/', 'src/domain/catalog/'];

/** A call to `activeCatalog` in any src/ file outside ACTIVE_CATALOG_FOLDERS: the caller is given the catalog instead. */
export function activeCatalogIssues(source) {
  const issues = [];
  if (!source.fileName.startsWith('src/') || ACTIVE_CATALOG_FOLDERS.some(folder => source.fileName.startsWith(folder))) return issues;
  walk(source, node => {
    if (callsNamed(node, 'activeCatalog')) {
      issues.push(`${source.fileName}:${lineAt(source, node.getStart(source))} reads the active catalog. Pass the catalog as a parameter.`);
    }
  });
  return issues;
}

export function workerCatalogIssues(graph) {
  const host = { fileExists: file => graph.has(file), readFile: () => undefined };
  const options = { moduleResolution: ts.ModuleResolutionKind.Bundler, allowJs: true };
  const chainByFile = new Map([[worker, [worker]]]);
  for (const [file, chain] of chainByFile) {
    if (file === activeCatalog) {
      return [`Server Worker reaches the active catalog through ${chain.join(' -> ')}. Pass the catalog as a parameter.`];
    }
    for (const { specifier, value } of graph.get(file) ?? []) {
      if (!value || !specifier.startsWith('.')) continue;
      const module = ts.resolveModuleName(specifier, file, options, host).resolvedModule;
      const next = module && posix.normalize(module.resolvedFileName);
      if (next && !chainByFile.has(next)) chainByFile.set(next, [...chain, next]);
    }
  }
  return [];
}
