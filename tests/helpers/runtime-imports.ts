/**
 * Which modules reach themselves through imports that are still there once the types are stripped: the loops in which
 * one module can be read before it has loaded. `import type`, `export type` and names marked `type` do not count. A
 * dynamic `import()` is left out: it runs after the modules around it have loaded, so it closes no loop at load time.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, posix, relative, resolve } from 'node:path';
import ts from 'typescript';

const SOURCE = /\.(ts|js)$/;

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(path) : SOURCE.test(entry.name) && !entry.name.endsWith('.d.ts') ? [path] : [];
  });
}

/** Whether an `import … from` or `export … from` statement still loads its module once the types are gone. */
function loads(statement: ts.ImportDeclaration | ts.ExportDeclaration): boolean {
  if (ts.isExportDeclaration(statement)) {
    const names = statement.exportClause;
    return !statement.isTypeOnly && (!names || !ts.isNamedExports(names) || names.elements.some(name => !name.isTypeOnly));
  }
  const clause = statement.importClause;
  if (!clause) return true;
  if (clause.phaseModifier === ts.SyntaxKind.TypeKeyword) return false;
  const names = clause.namedBindings;
  return !!clause.name || !names || !ts.isNamedImports(names) || names.elements.some(name => !name.isTypeOnly);
}

/** The files of `known` that `file` loads. */
function loaded(file: string, known: ReadonlySet<string>): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  return source.statements.flatMap(statement => {
    if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) return [];
    const from = statement.moduleSpecifier;
    if (!from || !ts.isStringLiteral(from) || !from.text.startsWith('.') || !loads(statement)) return [];
    const base = resolve(dirname(file), from.text);
    const found = [base, `${base}.ts`, `${base}.js`, base.replace(/\.js$/, '.ts'), `${base}/index.ts`].find(path => known.has(path));
    return found ? [found] : [];
  });
}

/** The groups of modules under `root` that reach themselves through run-time imports: each group's files sorted, as
 * paths from `root`, the longest group first. */
export function runtimeLoops(root: string): string[][] {
  const files = sourceFiles(resolve(root)).sort(), known = new Set(files);
  const imports = new Map(files.map(file => [file, loaded(file, known)]));
  // Tarjan's strongly connected components: `low` is the earliest file still open that a file reaches.
  const order = new Map<string, number>(), low = new Map<string, number>(), open: string[] = [], groups: string[][] = [];
  const visit = (file: string) => {
    order.set(file, order.size);
    low.set(file, order.get(file)!);
    open.push(file);
    for (const next of imports.get(file)!) {
      if (!order.has(next)) visit(next);
      if (open.includes(next)) low.set(file, Math.min(low.get(file)!, low.get(next)!));
    }
    if (low.get(file) !== order.get(file)) return;
    const group = open.splice(open.indexOf(file));
    if (group.length > 1) groups.push(group.map(path => relative(resolve(root), path).split(/[\\/]/).join(posix.sep)).sort());
  };
  for (const file of files) if (!order.has(file)) visit(file);
  return groups.sort((a, b) => b.length - a.length || a[0]!.localeCompare(b[0]!));
}
