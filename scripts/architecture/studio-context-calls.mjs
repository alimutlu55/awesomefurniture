// B92: a function that takes the studio context takes it first. TypeScript holds its own callers to that; nothing
// holds JavaScript (checkJs is off) or code run in the page from a module imported by URL (`await import('/src/...')`,
// also inside a template string sent to the page), where a missing or misplaced context, or a name its module no longer
// exports, is only found when that code runs. This finds them: every such call whose first argument is not a context by
// its name or by how it is made, and every imported name its module does not export.
import ts from 'typescript';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

/** A context by its name (`studioCtx`, the page's or a test's) or how it is made (`platformStudio()`, `catalog.items`). */
const CONTEXT_NAME = /^(_?studioCtx|known|pageStudioCtx|pageStudioCtx|testStudio|PLATFORM_STUDIO|platformPort|port|platform|catalog)$/;
const CONTEXT_MEMBER = /\.(items|known|port|studioCtx|platformKnown|platformStudio)$/;
const CONTEXT_MADE = /^(platformStudio|studioContext|resolvingContext)\(/;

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
  const path = join(root, file);
  if (!parsed.has(path)) {
    const text = readFileSync(path, 'utf8');
    parsed.set(path, ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /\.[cm]?js$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS));
  }
  return parsed.get(path);
}

const takesItFirst = fn => !!fn?.parameters?.[0] && ts.isIdentifier(fn.parameters[0].name) && fn.parameters[0].name.text === 'studioCtx';
const functionOf = node => node && (ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node)) ? node : undefined;

/** What `file` exports as `name`, following `export ... from`: `{ fn }` with the function it is (none for a class, an
 * object or a type), or undefined when it exports nothing by that name. */
function exportOf(root, file, name, seen = new Set()) {
  if (!file.startsWith('src/') || seen.has(`${file}#${name}`)) return undefined;
  seen.add(`${file}#${name}`);
  const sf = sourceOf(root, file), local = new Map();
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st) || ts.isInterfaceDeclaration(st) || ts.isTypeAliasDeclaration(st) || ts.isEnumDeclaration(st)) {
      if (st.name) local.set(st.name.text, { fn: functionOf(st) });
    }
    if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) local.set(d.name.text, { fn: functionOf(d.initializer) });
  }
  for (const st of sf.statements) {
    const exported = st.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword);
    if (exported && 'name' in st && st.name && ts.isIdentifier(st.name) && st.name.text === name) return local.get(name) ?? {};
    if (exported && ts.isVariableStatement(st) && st.declarationList.declarations.some(d => ts.isIdentifier(d.name) && d.name.text === name)) return local.get(name);
    if (!ts.isExportDeclaration(st)) continue;
    const target = st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? moduleFile(root, file, st.moduleSpecifier.text) : undefined;
    if (!st.exportClause) { const found = target && exportOf(root, target, name, seen); if (found) return found; continue; }
    if (!ts.isNamedExports(st.exportClause)) { if (st.exportClause.name.text === name) return {}; continue; }
    const el = st.exportClause.elements.find(e => e.name.text === name);
    if (!el) continue;
    const original = (el.propertyName ?? el.name).text;
    if (st.moduleSpecifier) return target ? exportOf(root, target, original, seen) : {};
    return local.get(original) ?? {};
  }
  return undefined;
}

/** The module an expression imports by URL or requires (`await import('/src/x.ts')`, `require('../src/x.ts')`), its
 * parentheses and `await` taken off, and whether by URL; undefined for anything else. */
function importedBy(root, file, node) {
  while (ts.isParenthesizedExpression(node) || ts.isAwaitExpression(node)) node = node.expression;
  if (!ts.isCallExpression(node) || !node.arguments[0] || !ts.isStringLiteralLike(node.arguments[0])) return undefined;
  const specifier = node.arguments[0].text, callee = node.expression;
  if (callee.kind === ts.SyntaxKind.ImportKeyword) return { target: moduleFile(root, file, specifier), byUrl: specifier.startsWith('/src/') };
  if (ts.isIdentifier(callee) && callee.text === 'require') return { target: moduleFile(root, file, specifier), byUrl: false };
  return undefined;
}

/** Code sent to the page as a template string, its `${...}` read as `__`, when it imports by URL. */
function templateCode(node) {
  if (ts.isNoSubstitutionTemplateLiteral(node)) return node.text.includes("import('/src/") ? node.text : undefined;
  if (!ts.isTemplateExpression(node)) return undefined;
  const text = node.head.text + node.templateSpans.map(span => '__' + span.literal.text).join('');
  return text.includes("import('/src/") ? text : undefined;
}

/** The calls in `file` to a context-first function whose first argument is not a context, and every name it imports that
 * its module no longer exports, as "file:line ...". JavaScript files are read whole; TypeScript files only where they
 * import by URL (their other calls and imports the compiler checks). Code sent to the page as a template string is read
 * as the code it is. */
export function studioContextCallIssues(root, file) {
  const javascript = /\.[cm]?js$/.test(file), text = readFileSync(join(root, file), 'utf8');
  if (!javascript && !text.includes("import('/src/")) return [];
  return scan(root, file, text, javascript, 0);
}

function scan(root, file, text, javascript, lineOffset) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, javascript ? ts.ScriptKind.JS : ts.ScriptKind.TS);
  const names = new Map(), modules = new Map(), issues = [];
  const at = node => `${file}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1 + lineOffset}`;
  const imported = (node, target, name) => {
    names.set(node.text, [target, name]);
    if (target.startsWith('src/') && !exportOf(root, target, name)) issues.push(`${at(node)} ${name} is not exported by ${target}`);
  };
  const bind = (pattern, from) => {
    if (!from?.target || (!javascript && !from.byUrl)) return;
    if (ts.isObjectBindingPattern(pattern)) {
      for (const el of pattern.elements) if (ts.isIdentifier(el.name)) imported(el.name, from.target, (el.propertyName ?? el.name).getText(sf));
    } else if (ts.isIdentifier(pattern)) modules.set(pattern.text, from.target);
  };
  const visit = node => {
    if (javascript && ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
      const target = moduleFile(root, file, node.moduleSpecifier.text);
      if (target) for (const el of node.importClause.namedBindings.elements) imported(el.name, target, (el.propertyName ?? el.name).text);
    }
    if (ts.isVariableDeclaration(node) && node.initializer) bind(node.name, importedBy(root, file, node.initializer));
    const code = templateCode(node);
    if (code) issues.push(...scan(root, file, code, true, sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + lineOffset));
    if (ts.isCallExpression(node)) {
      const callee = node.expression, inline = ts.isPropertyAccessExpression(callee) ? importedBy(root, file, callee.expression) : undefined;
      const target = ts.isIdentifier(callee) ? names.get(callee.text)
        : ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && modules.has(callee.expression.text) ? [modules.get(callee.expression.text), callee.name.text]
        : inline?.target && (javascript || inline.byUrl) ? [inline.target, callee.name.text] : undefined;
      if (target && takesItFirst(exportOf(root, target[0], target[1])?.fn) && !(node.arguments[0] && looksLikeContext(node.arguments[0].getText(sf)))) {
        issues.push(`${at(node)} ${node.getText(sf).slice(0, 120).replace(/\s+/g, ' ')}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return issues;
}
