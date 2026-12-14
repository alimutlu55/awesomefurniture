import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { callsNamed, lineAt, parseSource, walk } from './source.mjs';

const platformFile = 'src/domain/catalog/platform-catalog.ts';
/** The registries' own complete profile (B91) is the tests' and scripts' standard: in src/ only platform-catalog.ts reads it
 * (the test helpers and scripts/ are not checked here). */
const REGISTRY_PROFILE_IMPORTERS = new Set([platformFile, 'src/domain/catalog/registry-profile.ts']);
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
/** What told furnidraw's hosts from a business's, removed by B89: every host is served from its directory entry. */
const HOST_LIST_NAMES = new Set(['PLATFORM_HOSTS']);
/** A host as a fixed list would write it: localhost, an IPv4 or bracketed IPv6 address, or a dotted lowercase name
 * (not a file name: one that ends in a file extension the app serves or builds from). */
const HOST_SHAPED = /^(?:localhost|\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-f:.]+\]|(?:[a-z0-9-]+\.)+[a-z]{2,})$/;
const FILE_NAME = /\.(?:html?|[cm]?js|ts|json|css|png|jpe?g|webp|svg|ico|txt|xml|md|map|woff2?)$/;
const hostShaped = text => HOST_SHAPED.test(text) && !FILE_NAME.test(text);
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

function kindField(node) {
  return (ts.isIdentifier(node) && node.text === 'kind') ||
    (ts.isPropertyAccessExpression(node) && node.name.text === 'kind') ||
    (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression) && node.argumentExpression.text === 'kind');
}

const platformLiteral = node => ts.isStringLiteralLike(node) && node.text === 'platform';

/**
 * B89's rule, run over `src/` and `scripts/business-directory.ts`: no `platform` host kind (a comparison of a `kind`
 * with `'platform'`, or `case 'platform'` under a switch on one), no `PLATFORM_HOSTS`, and no fixed host list (an array
 * literal whose elements are all host-shaped strings). Hosts come from the directory.
 */
export function hostRuleIssues(source) {
  const issues = [];
  const add = (node, fix) => issues.push(`${source.fileName}:${lineAt(source, node.getStart(source))} ${fix}`);
  const compare = (node, left, right) => {
    left = unwrap(left);
    right = unwrap(right);
    if ((kindField(left) && platformLiteral(right)) || (kindField(right) && platformLiteral(left))) {
      add(node, "A 'platform' kind. Serve every host from its directory entry, by its agreement (B89).");
    }
  };
  walk(source, node => {
    if (ts.isBinaryExpression(node) && equality.has(node.operatorToken.kind)) compare(node, node.left, node.right);
    if (ts.isCaseClause(node)) compare(node, node.parent.parent.expression, node.expression);
    if ((ts.isIdentifier(node) || (ts.isStringLiteralLike(node) && ts.isPropertyAssignment(node.parent) && node.parent.name === node)) &&
        HOST_LIST_NAMES.has(node.text)) {
      add(node, `Host list ${node.text}. Hosts come from the directory: a record's hosts or the development mapping (B89).`);
    }
    if (ts.isArrayLiteralExpression(node) && node.elements.length > 0 &&
        node.elements.every(element => ts.isStringLiteralLike(element) && hostShaped(element.text))) {
      add(node, 'Fixed host list. Hosts come from the directory: a record\'s hosts or the development mapping (B89).');
    }
  });
  return issues;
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
    if (callsNamed(node, 'whileResolving') && file !== 'src/domain/catalog/registry-items.ts') {
      add(node, 'Resolve-scoped items outside registry-items.ts. Resolve with withRegistryItems (B87).');
    }
    if (callsNamed(node, 'whileAnswering') && file !== 'src/app/agent-mcp.ts') {
      add(node, 'Request-scoped items outside the agents\' server (agent-mcp.ts). Pass the request\'s known items as a parameter (B90).');
    }
    if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier) &&
        /(^|\/)registry-profile(\.ts)?$/.test(node.moduleSpecifier.text) && !REGISTRY_PROFILE_IMPORTERS.has(file)) {
      add(node, 'The registries\' profile outside platform-catalog.ts. It is the tests\' standard, never a studio\'s profile: a studio states its own (B91).');
    }
  });
  return issues;
}
