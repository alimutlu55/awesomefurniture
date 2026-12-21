// B92: a function that takes the studio context takes it first. TypeScript holds its own callers to that; nothing
// holds JavaScript (checkJs is off) or code run in the page from a module imported by URL (`await import('/src/...')`),
// where a missing or misplaced context is only found when that code runs. This finds them: every such call whose first
// argument is not a context by its name or by how it is made.
import ts from 'typescript';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

/** A context by its name (`studioCtx`, the page's or a test's) or how it is made (`platformStudio()`, `catalog.items`). */
const CONTEXT_NAME = /^(_?studioCtx|known|pageKnown|pageStudioCtx|testKnown|PLATFORM_KNOWN|PLATFORM_STUDIO|PLATFORM_PORT|platformPort|port|platform|catalog)$/;
const CONTEXT_MEMBER = /\.(items|known|port|studioCtx|platformKnown|platformStudio)$/;
const CONTEXT_MADE = /^(platformStudio|studioContext|catalogPort|resolvingContext)\(/;

export function looksLikeContext(text) {
  const t = text.replace(/\s+|\/\*.*?\*\//g, '').replace(/^\((.*)\)$/, '$1');
  return CONTEXT_NAME.test(t) || CONTEXT_MEMBER.test(t) || CONTEXT_MADE.test(t);
}

/** The repo file a module specifier names, from `file`, or undefined. */
function moduleFile(root, file, specifier) {
  const path = specifier.startsWith('/src/') ? specifier.slice(1) : specifier.startsWith('.') ? normalize(join(dirname(file), specifier)) : undefined;
  if (!path) return undefined;
  for (const c of [path, path.replace(/\.js$/, '.ts'), `${path}.ts`, `${path}.js`]) if (existsSync(join(root, c))) return c;
  return undefined;
}

const parsed = new Map();
function sourceOf(root, file) {
  if (!parsed.has(file)) {
    const text = readFileSync(join(root, file), 'utf8');
    parsed.set(file, ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /\.[cm]?js$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS));
  }
  return parsed.get(file);
}

/** Whether `name`, exported by `file`, takes the studio context first (following `export ... from`). */
function takesContextFirst(root, file, name, seen = new Set()) {
  if (!file.startsWith('src/') || seen.has(`${file}#${name}`)) return false;
  seen.add(`${file}#${name}`);
  const sf = sourceOf(root, file);
  for (const st of sf.statements) {
    const exported = st.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword);
    const first = fn => fn.parameters[0] && ts.isIdentifier(fn.parameters[0].name) && fn.parameters[0].name.text === 'studioCtx';
    if (exported && ts.isFunctionDeclaration(st) && st.name?.text === name) return first(st);
    if (exported && ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.name.text === name) return !!d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer)) && first(d.initializer);
      }
    }
    if (ts.isExportDeclaration(st) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) {
      const target = moduleFile(root, file, st.moduleSpecifier.text);
      if (!target) continue;
      if (!st.exportClause) { if (takesContextFirst(root, target, name, seen)) return true; continue; }
      if (ts.isNamedExports(st.exportClause)) {
        const el = st.exportClause.elements.find(e => e.name.text === name);
        if (el) return takesContextFirst(root, target, (el.propertyName ?? el.name).text, seen);
      }
    }
  }
  return false;
}

/** The calls in `file` to a context-first function whose first argument is not a context, as "file:line call". JavaScript
 * files are read whole; TypeScript files only where they import by URL (their other calls the compiler checks). */
export function studioContextCallIssues(root, file) {
  const javascript = /\.[cm]?js$/.test(file), text = readFileSync(join(root, file), 'utf8');
  if (!javascript && !text.includes("import('/src/")) return [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, javascript ? ts.ScriptKind.JS : ts.ScriptKind.TS);
  const names = new Map(), modules = new Map(), issues = [];
  const bind = (pattern, target, byUrl) => {
    if (!target || (!javascript && !byUrl)) return;
    if (ts.isObjectBindingPattern(pattern)) for (const el of pattern.elements) names.set(el.name.getText(sf), [target, (el.propertyName ?? el.name).getText(sf)]);
    else if (ts.isIdentifier(pattern)) modules.set(pattern.text, target);
  };
  const visit = node => {
    if (javascript && ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
      const target = moduleFile(root, file, node.moduleSpecifier.text);
      if (target) for (const el of node.importClause.namedBindings.elements) names.set(el.name.text, [target, (el.propertyName ?? el.name).text]);
    }
    if (ts.isVariableDeclaration(node) && node.initializer) {
      let init = node.initializer, byUrl = false;
      if (ts.isAwaitExpression(init)) init = init.expression;
      if (ts.isCallExpression(init) && init.arguments[0] && ts.isStringLiteralLike(init.arguments[0])) {
        const callee = init.expression, specifier = init.arguments[0].text;
        if (callee.kind === ts.SyntaxKind.ImportKeyword) byUrl = specifier.startsWith('/src/');
        if (callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === 'require')) bind(node.name, moduleFile(root, file, specifier), byUrl);
      }
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const target = ts.isIdentifier(callee) ? names.get(callee.text)
        : ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && modules.has(callee.expression.text) ? [modules.get(callee.expression.text), callee.name.text] : undefined;
      if (target && takesContextFirst(root, target[0], target[1]) && !(node.arguments[0] && looksLikeContext(node.arguments[0].getText(sf)))) {
        issues.push(`${file}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1} ${node.getText(sf).slice(0, 120).replace(/\s+/g, ' ')}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return issues;
}
