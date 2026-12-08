import { readdirSync } from 'node:fs';
import { posix } from 'node:path';
import ts from 'typescript';

/** @param {string} directory @returns {string[]} */
export function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap(entry => {
      const file = posix.join(directory, entry.name);
      return entry.isDirectory() ? sourceFiles(file) : /\.[jt]sx?$/.test(file) ? [file] : [];
    })
    .sort();
}

export function parseSource(file, text) {
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
}

export function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, child => walk(child, visit));
}

export function lineAt(source, position) {
  return source.getLineAndCharacterOfPosition(position).line + 1;
}

export function callsNamed(node, name) {
  if (!ts.isCallExpression(node)) return false;
  const callee = node.expression;
  return (ts.isIdentifier(callee) && callee.text === name) ||
    (ts.isPropertyAccessExpression(callee) && callee.name.text === name) ||
    (ts.isElementAccessExpression(callee) && ts.isStringLiteral(callee.argumentExpression) && callee.argumentExpression.text === name);
}

// The input is used by both the command-line and registry-backed ratchets.
export function excessKeys(keys, limit = []) {
  const allowed = new Set(limit);
  return keys.filter(key => !allowed.has(key));
}
