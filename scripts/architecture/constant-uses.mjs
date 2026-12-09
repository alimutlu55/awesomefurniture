import ts from 'typescript';
import { lineAt, walk } from './source.mjs';

const tasks = {
  PANEL: 'B08, B09',
  PLINTH: 'B11',
  BACK_PANEL: 'B12',
  BACK_REAR_LIP: 'B12',
  PARTITION_SETBACK: 'B12',
  FITTING_SETBACK: 'B12',
  INNER_FRONT_GAP: 'B13',
  INNER_FRONT_REVEAL: 'B13',
  DOOR: 'B13',
  RAIL_DROP: 'B14',
  MIN_HANGING_DEPTH: 'B14',
  SYSTEM_LINE: 'B31',
  FRONT_REVEALS_MM: 'B13',
  STOCK: 'B16',
  LIFT_TRAVEL: 'B17',
  FLOOR_CLEAR: 'B17',
  FOLD_T: 'B17',
};

function rangesToSkip(source) {
  const ranges = new Map();
  walk(source, node => {
    if (ts.isImportDeclaration(node) || ts.isImportEqualsDeclaration(node) ||
        ts.isExportDeclaration(node) ||
        ts.isRegularExpressionLiteral(node) || ts.isTemplateLiteralToken(node) || ts.isJsxText(node)) {
      ranges.set(node.getStart(source), node.end);
    }
  });
  return ranges;
}

function aliasedImports(source) {
  const aliases = new Map();
  for (const stmt of source.statements) {
    if (!ts.isImportDeclaration(stmt) || stmt.importClause?.isTypeOnly) continue;
    const bindings = stmt.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const el of bindings.elements) {
      if (el.isTypeOnly || !el.propertyName) continue;
      const orig = el.propertyName.text, local = el.name.text;
      if (Object.hasOwn(tasks, orig) && local !== orig) aliases.set(local, orig);
    }
  }
  return aliases;
}

function bindingNames(name, out) {
  if (ts.isIdentifier(name)) out.add(name.text);
  else if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) {
    for (const el of name.elements) if (ts.isBindingElement(el)) bindingNames(el.name, out);
  }
}

function collectAliasUses(source, aliases, uses) {
  const add = (orig, node) => {
    if (!uses.has(orig)) uses.set(orig, new Set());
    uses.get(orig).add(lineAt(source, node.getStart(source)));
  };
  const visit = (node, shadowed) => {
    if (ts.isImportDeclaration(node) || ts.isImportEqualsDeclaration(node) || ts.isExportDeclaration(node) || ts.isTypeNode(node)) return;
    if (ts.isIdentifier(node)) {
      const orig = aliases.get(node.text);
      if (orig && !shadowed.has(node.text)) {
        const p = node.parent;
        const isPropName = (ts.isPropertyAccessExpression(p) && p.name === node)
          || (ts.isPropertyAssignment(p) && p.name === node)
          || (ts.isMethodDeclaration(p) && p.name === node)
          || (ts.isPropertyDeclaration(p) && p.name === node)
          || (ts.isLabeledStatement(p) && p.label === node);
        if (!isPropName) add(orig, node);
      }
      return;
    }
    let nextShadowed = shadowed;
    const shadow = name => {
      if (nextShadowed === shadowed) nextShadowed = new Set(shadowed);
      bindingNames(name, nextShadowed);
    };
    if (ts.isFunctionLike(node)) {
      if (node.name && ts.isIdentifier(node.name)) shadow(node.name);
      for (const param of node.parameters) shadow(param.name);
    } else if (ts.isCatchClause(node) && node.variableDeclaration) {
      shadow(node.variableDeclaration.name);
    } else if (ts.isBlock(node) || ts.isModuleBlock(node)) {
      for (const s of node.statements) {
        if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) shadow(d.name);
        else if ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)) && s.name) shadow(s.name);
      }
    } else if ((ts.isForStatement(node) || ts.isForInStatement(node) || ts.isForOfStatement(node))
      && node.initializer && ts.isVariableDeclarationList(node.initializer)) {
      for (const d of node.initializer.declarations) shadow(d.name);
    }
    ts.forEachChild(node, child => visit(child, nextShadowed));
  };
  ts.forEachChild(source, child => visit(child, new Set()));
}

export function constantUseLines(source) {
  const ranges = rangesToSkip(source);
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, source.languageVariant, source.text);
  const uses = new Map();
  for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
    const start = scanner.getTokenStart();
    const end = ranges.get(start);
    if (end !== undefined) {
      scanner.setTextPos(end);
      continue;
    }
    const name = scanner.getTokenValue();
    if (token !== ts.SyntaxKind.Identifier || !Object.hasOwn(tasks, name)) continue;
    if (!uses.has(name)) uses.set(name, new Set());
    uses.get(name).add(lineAt(source, start));
  }
  const aliases = aliasedImports(source);
  if (aliases.size > 0) collectAliasUses(source, aliases, uses);
  return uses;
}

export function constantUseIssues(file, uses, limits = {}) {
  const issues = [];
  for (const [name, lines] of uses) {
    const limit = limits[name] ?? 0;
    if (lines.size <= limit) continue;
    const locations = [...lines].slice(0, 3).map(line => `${file}:${line}`);
    issues.push(`${file}: ${name} occurs on ${lines.size} lines, limit ${limit}. Use the piece settings as described in ${tasks[name]}.\n    ${locations.join('\n    ')}`);
  }
  return issues;
}
