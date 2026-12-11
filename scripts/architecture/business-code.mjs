import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { callsNamed, lineAt, parseSource, walk } from './source.mjs';

const platformFile = 'src/domain/catalog/platform-catalog.ts';
const activeCatalogFile = 'src/domain/catalog/active-catalog.ts';
const catalogWorkers = new Set([
  'src/presentation/editor/planner-worker.ts',
  'src/presentation/experience/spec-worker.ts',
]);
/** The platform studio's identity, removed by B66: the studio is the installed profile's. Exact names only
 * (isPlatformFamily, isPlatformUnit and isPlatformFrontDecor are about platform items, not the platform studio). */
const PLATFORM_STUDIO_NAMES = new Set(['isPlatform', 'PLATFORM_STUDIO', 'StudioIdentity']);
/** The page signals and the registry flag that told furnidraw from a business, removed by B88: what differs is a
 * feature the installed catalog's agreement holds. Exact names only. */
const PAGE_SIGNAL_NAMES = new Set(['platformOnly', 'hasBusinessScript']);
const equality = new Set([
  ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken,
]);

export function publicBusinessId() {
  const source = parseSource(platformFile, readFileSync(platformFile, 'utf8'));
  let publicBusiness;
  walk(source, node => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'PUBLIC_BUSINESS' &&
        node.initializer && ts.isStringLiteralLike(node.initializer)) publicBusiness = node.initializer.text;
  });
  if (!publicBusiness) throw new Error(`Read PUBLIC_BUSINESS from ${platformFile} to check business comparisons.`);
  return publicBusiness;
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

function namesPublicBusiness(node, publicId) {
  return (ts.isIdentifier(node) && node.text === 'PUBLIC_BUSINESS') ||
    (ts.isPropertyAccessExpression(node) && node.name.text === 'PUBLIC_BUSINESS') ||
    (ts.isStringLiteralLike(node) && node.text === publicId);
}

export function businessCodeIssues(source, publicId) {
  const file = source.fileName;
  const issues = [];
  const add = (node, fix) => issues.push(`${file}:${lineAt(source, node.getStart(source))} ${fix}`);
  const compare = (node, left, right) => {
    left = unwrap(left);
    right = unwrap(right);
    if (namesPublicBusiness(left, publicId) || namesPublicBusiness(right, publicId) ||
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
    // An identifier, a private name (#isPlatform, its text without the #) or a quoted property name.
    const name = ts.isIdentifier(node) ? node.text : ts.isPrivateIdentifier(node) ? node.text.slice(1)
      : ts.isStringLiteralLike(node) && (ts.isPropertyAssignment(node.parent) || ts.isPropertySignature(node.parent) ||
        ts.isPropertyDeclaration(node.parent) || ts.isMethodDeclaration(node.parent)) && node.parent.name === node ? node.text
      : undefined;
    if (name !== undefined && PLATFORM_STUDIO_NAMES.has(name)) {
      add(node, `Platform studio identity ${name}. Read the studio from the installed profile (B66).`);
    }
    if (name !== undefined && PAGE_SIGNAL_NAMES.has(name)) {
      add(node, `Page signal ${name}. Ask the installed catalog's agreement (appAgrees) (B88).`);
    }
    if (callsNamed(node, 'installCatalog') && !file.startsWith('src/app/') && !catalogWorkers.has(file)) {
      add(node, 'Catalog installation outside an entry point. Install in src/app/ or a design worker entry point.');
    }
    if (callsNamed(node, 'useInstalledItems') && file !== activeCatalogFile) {
      add(node, 'Installed items set outside active-catalog.ts. Only installCatalog may call useInstalledItems.');
    }
  });
  return issues;
}
