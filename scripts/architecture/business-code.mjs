import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';
import { callsNamed, lineAt, parseSource, walk } from './source.mjs';

const platformFile = 'src/domain/catalog/platform-catalog.ts';
const catalogWorkers = new Set([
  'src/presentation/editor/planner-worker.ts',
  'src/presentation/experience/spec-worker.ts',
]);
const equality = new Set([
  ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken,
]);

export function knownBusinessIds() {
  const source = parseSource(platformFile, readFileSync(platformFile, 'utf8'));
  let publicBusiness;
  walk(source, node => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'PUBLIC_BUSINESS' &&
        node.initializer && ts.isStringLiteralLike(node.initializer)) publicBusiness = node.initializer.text;
  });
  if (!publicBusiness) throw new Error(`Read PUBLIC_BUSINESS from ${platformFile} to check business comparisons.`);
  const fixtures = readdirSync('tests/fixtures/businesses').filter(file => file.endsWith('.json'));
  return new Set([publicBusiness, ...fixtures.map(file => file.slice(0, -5))]);
}

function unwrap(node) {
  while (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) ||
         ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node) || ts.isTypeAssertionExpression(node)) {
    node = node.expression;
  }
  return node;
}

function businessField(node) {
  return (ts.isPropertyAccessExpression(node) && node.name.text === 'business') ||
    (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression) && node.argumentExpression.text === 'business');
}

function namesBusiness(node, ids) {
  return (ts.isIdentifier(node) && node.text === 'PUBLIC_BUSINESS') ||
    (ts.isPropertyAccessExpression(node) && node.name.text === 'PUBLIC_BUSINESS') ||
    (ts.isStringLiteralLike(node) && ids.has(node.text));
}

export function businessCodeIssues(source, ids) {
  const file = source.fileName;
  const issues = [];
  const add = (node, fix) => issues.push(`${file}:${lineAt(source, node.getStart(source))} ${fix}`);
  const compare = (node, left, right) => {
    left = unwrap(left);
    right = unwrap(right);
    if (namesBusiness(left, ids) || namesBusiness(right, ids) ||
        (businessField(left) && ts.isStringLiteralLike(right)) ||
        (businessField(right) && ts.isStringLiteralLike(left))) {
      add(node, 'Business-specific comparison. Use profile data and the resolved catalog.');
    }
  };

  walk(source, node => {
    if (ts.isBinaryExpression(node) && equality.has(node.operatorToken.kind)) compare(node, node.left, node.right);
    if (ts.isCaseClause(node)) compare(node, node.parent.parent.expression, node.expression);
    if ((ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) &&
        node.text.startsWith('b:') && !file.startsWith('src/domain/catalog/')) {
      add(node, 'Business item ID literal. Construct own IDs with ownItemId in src/domain/catalog/.');
    }
    if (callsNamed(node, 'installCatalog') && !file.startsWith('src/app/') && !catalogWorkers.has(file)) {
      add(node, 'Catalog installation outside an entry point. Install in src/app/ or a design worker entry point.');
    }
  });
  return issues;
}
