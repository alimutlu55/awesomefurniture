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
