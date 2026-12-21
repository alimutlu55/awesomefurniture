import ts from 'typescript';
import { lineAt, walk } from './source.mjs';

/** The studio context rule (B92): what a business's profile resolves to is one StudioContext, the parameter `studioCtx`,
 * first in a domain function and received only by factories (create*), constructors and src/app in the other layers,
 * which read it from their ports. A contract's callback (a registry entry's `saved`, a rule pack's `evaluate`) takes it
 * where the contract puts it, after what every implementation reads, so one that does not need it leaves it out: the
 * contract is a member's function type or a method signature, a callback an object's member. The catalog module alone
 * names the items it builds the context from. */
const CATALOG_MODULE = 'src/domain/catalog/';
const OLD_TYPE = /\b(KnownItems|CatalogPort)\b/;

function functionName(node) {
  if (node.name && ts.isIdentifier(node.name)) return node.name.text;
  const parent = node.parent;
  if (parent && (ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent) || ts.isPropertyDeclaration(parent)) &&
      parent.name && ts.isIdentifier(parent.name)) return parent.name.text;
  return '';
}

/** A contract's member (its function type, a method signature) or a callback written as an object's member. */
function contractMember(node) {
  const parent = node.parent;
  if (ts.isMethodSignature(node)) return true;
  if (ts.isFunctionTypeNode(node)) return !!parent && ts.isPropertySignature(parent);
  if (ts.isMethodDeclaration(node)) return !!parent && ts.isObjectLiteralExpression(parent);
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return !!parent && ts.isPropertyAssignment(parent) && parent.initializer === node;
  return false;
}

function takesStudioCtx(parameter) {
  if (ts.isIdentifier(parameter.name)) return parameter.name.text === 'studioCtx';
  if (ts.isObjectBindingPattern(parameter.name)) {
    return parameter.name.elements.some(element => ts.isIdentifier(element.name) && element.name.text === 'studioCtx');
  }
  return false;
}

export function studioContextIssues(source) {
  const file = source.fileName, issues = [];
  if (!file.startsWith('src/') || file.startsWith(CATALOG_MODULE)) return issues;
  const domain = file.startsWith('src/domain/'), app = file.startsWith('src/app/');
  const add = (node, fix) => issues.push(`${file}:${lineAt(source, node.getStart(source))} ${fix}`);
  walk(source, node => {
    if (!ts.isFunctionLike(node) || !node.parameters) return;
    const factory = ts.isConstructorDeclaration(node) || functionName(node).startsWith('create');
    node.parameters.forEach((parameter, index) => {
      if (ts.isIdentifier(parameter.name) && parameter.name.text === 'known') {
        add(parameter, 'a parameter named known: take the studio context, `studioCtx` (B92).');
      }
      if (parameter.type && OLD_TYPE.test(parameter.type.getText(source))) {
        add(parameter, 'a parameter typed KnownItems or CatalogPort: take StudioContext as `studioCtx` (B92).');
      }
      if (!takesStudioCtx(parameter)) return;
      if (domain && ts.isIdentifier(parameter.name) && index !== 0 && !contractMember(node)) {
        add(parameter, 'studioCtx must be the first parameter of a domain function (B92).');
      }
      if (!domain && !app && !factory) {
        add(parameter, 'only a factory, a constructor or src/app takes studioCtx; read it from the ports (B92).');
      }
    });
  });
  return issues;
}

/** The exported factories of a module that take the studio context: each `create*` whose first parameter is `studioCtx`
 * or an object that destructures it. Each must refuse to start without it (`requireStudioCtx`). */
export function studioFactories(source) {
  const names = [];
  for (const statement of source.statements) {
    const exported = statement.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!exported || !ts.isFunctionDeclaration(statement) || !statement.name?.text.startsWith('create')) continue;
    const first = statement.parameters[0];
    if (first && takesStudioCtx(first)) names.push(statement.name.text);
  }
  return names;
}
