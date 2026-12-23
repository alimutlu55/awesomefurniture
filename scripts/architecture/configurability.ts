import ts from 'typescript';
import { excessKeys, layerOf, walk } from './source.mjs';

export const isSerializationFile = (file: string): boolean => file.includes('/infrastructure/serialization/');
export const isDomainFile = (file: string): boolean => layerOf(file) === 'domain';
const wardrobe = 'src/furniture/domain/wardrobe/';
const constructionFiles = new Set([
  wardrobe + 'carcass.ts', wardrobe + 'catalog.js', wardrobe + 'front-styles.ts', wardrobe + 'plinth-values.ts',
  wardrobe + 'back-values.ts', wardrobe + 'front-values.ts', wardrobe + 'drawer-stacks.ts',
  wardrobe + 'plinth-setback.ts', wardrobe + 'open-floor.ts', wardrobe + 'wall-strips.ts', 'src/design/domain/wardrobe/front-settings.ts', 'src/spec/domain/keep-in.ts',
]);
/** The rules of furniture itself and of building it, and the folders of the same subjects in the other modules. */
const constructionDirectories = ['src/furniture/domain', 'src/furniture/domain/construction', 'src/build/domain', 'src/planner/domain'];
const constructionSubjects = new Set(['kitchen', 'make', 'boards', 'furniture', 'planner', 'hardware']);

export function isConstructionFile(file: string): boolean {
  return constructionFiles.has(file) ||
    constructionDirectories.includes(file.slice(0, file.lastIndexOf('/'))) ||
    (isDomainFile(file) && constructionSubjects.has(file.split('/')[3] ?? ''));
}

function unwrap(expression: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(expression) || ts.isAsExpression(expression) ||
         ts.isSatisfiesExpression(expression) || ts.isTypeAssertionExpression(expression) || ts.isNonNullExpression(expression)) {
    expression = expression.expression;
  }
  return expression;
}

const arithmetic = new Set([
  ts.SyntaxKind.PlusToken, ts.SyntaxKind.MinusToken, ts.SyntaxKind.AsteriskToken, ts.SyntaxKind.AsteriskAsteriskToken,
  ts.SyntaxKind.SlashToken, ts.SyntaxKind.PercentToken, ts.SyntaxKind.QuestionQuestionToken,
]);

function isReference(expression: ts.Expression): boolean {
  return ts.isIdentifier(expression) || ts.isPropertyAccessExpression(expression) || ts.isElementAccessExpression(expression);
}

function numeric(expression: ts.Expression): boolean {
  const node = unwrap(expression);
  if (ts.isNumericLiteral(node)) return true;
  if (ts.isPrefixUnaryExpression(node)) {
    return (node.operator === ts.SyntaxKind.PlusToken || node.operator === ts.SyntaxKind.MinusToken) && numeric(node.operand);
  }
  if (ts.isBinaryExpression(node) && arithmetic.has(node.operatorToken.kind)) {
    const left = numeric(node.left), right = numeric(node.right);
    return (left || right) && (left || isReference(unwrap(node.left))) && (right || isReference(unwrap(node.right)));
  }
  if (ts.isArrayLiteralExpression(node)) return node.elements.length > 0 && node.elements.every(numeric);
  if (ts.isObjectLiteralExpression(node)) {
    return node.properties.length > 0 &&
      node.properties.every(prop => ts.isPropertyAssignment(prop) && numeric(prop.initializer));
  }
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) && node.expression.expression.text === 'Object' &&
      node.expression.name.text === 'freeze' && node.arguments.length === 1) {
    return numeric(node.arguments[0]!);
  }
  return false;
}

export function numericExports(source: ts.SourceFile): string[] {
  const localExports = new Set(source.statements.flatMap(statement =>
    ts.isExportDeclaration(statement) && !statement.isTypeOnly && !statement.moduleSpecifier &&
      statement.exportClause && ts.isNamedExports(statement.exportClause)
      ? statement.exportClause.elements.filter(element => !element.isTypeOnly).map(element => (element.propertyName ?? element.name).text)
      : []));

  return source.statements.flatMap(statement => {
    if (!ts.isVariableStatement(statement) || !(statement.declarationList.flags & ts.NodeFlags.Const)) return [];
    const exported = statement.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword);
    return statement.declarationList.declarations.flatMap(declaration =>
      declaration.initializer && ts.isIdentifier(declaration.name) &&
      (exported || localExports.has(declaration.name.text)) && numeric(declaration.initializer) ? [declaration.name.text] : []);
  });
}

const namedDomainLists = new Map([
  ['src/catalogue/domain/materials/decor-types.ts', new Set(['DecorCategory'])],
  ['src/design/domain/wardrobe/material-choices.ts', new Set(['TargetZone'])],
  ['src/catalogue/domain/materials/configured-materials.ts', new Set(['LegacyFinish'])],
  ['src/catalogue/domain/construction/joint-methods.ts', new Set(['JOINT_SYSTEMS'])],
  ['src/catalogue/domain/construction/back-methods.ts', new Set(['BACK_FIXINGS'])],
  ['src/catalogue/domain/wardrobe/handles.ts', new Set(['HANDLE_KINDS'])],
]);

function isNamedListValue(node: ts.Node): boolean {
  return ts.isUnionTypeNode(node) || ts.isArrayLiteralExpression(node) ||
    (ts.isTypeOperatorNode(node) && node.operator === ts.SyntaxKind.KeyOfKeyword && ts.isTypeQueryNode(node.type)) ||
    (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) && node.expression.name.text === 'map');
}

type CollectionIds = ReadonlyMap<string, ReadonlySet<string>>;
type ClosedList = { key: string; collections: string[] };

function zodCall(node: ts.Node, method: string): boolean {
  return ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
    ts.isIdentifier(node.expression.expression) && node.expression.expression.text === 'z' && node.expression.name.text === method;
}

function literalUnion(argument: ts.Expression | undefined): boolean {
  if (!argument) return false;
  const node = unwrap(argument);
  if (ts.isArrayLiteralExpression(node)) return node.elements.length >= 2 && node.elements.every(item => zodCall(unwrap(item), 'literal'));
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression) || node.expression.name.text !== 'map') return false;
  const callback = node.arguments[0];
  if (!callback || !(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))) return false;
  if (!ts.isBlock(callback.body)) return zodCall(unwrap(callback.body), 'literal');
  const returns = callback.body.statements.filter(ts.isReturnStatement);
  return returns.length > 0 && returns.every(statement => statement.expression && zodCall(unwrap(statement.expression), 'literal'));
}

function stringMembers(node: ts.Node): string[] {
  if (!(ts.isArrayLiteralExpression(node) || ts.isUnionTypeNode(node))) return [];
  const members: readonly ts.Node[] = ts.isArrayLiteralExpression(node) ? node.elements : node.types;
  if (members.length < 2) return [];
  const values = members.map(member => {
    const value = ts.isLiteralTypeNode(member) ? member.literal : member;
    return ts.isStringLiteralLike(value) ? value.text : undefined;
  });
  return values.every(value => value !== undefined) ? values : [];
}

function ownerName(node: ts.Node): string {
  for (let parent = node.parent; parent && !ts.isSourceFile(parent); parent = parent.parent) {
    if (ts.isPropertyAssignment(parent) || ts.isVariableDeclaration(parent) || ts.isTypeAliasDeclaration(parent) ||
        ts.isPropertySignature(parent) || ts.isPropertyDeclaration(parent)) {
      return ts.isStringLiteral(parent.name) ? parent.name.text : parent.name.getText();
    }
  }
  return '<anonymous>';
}

export function closedLists(source: ts.SourceFile, collectionIds: CollectionIds): ClosedList[] {
  const lists: ClosedList[] = [];
  if (!(isDomainFile(source.fileName) || isSerializationFile(source.fileName))) return lists;
  const counts = new Map<string, number>();
  const schemaPayloads = new Set<ts.Node>();
  const names = namedDomainLists.get(source.fileName);
  const add = (name: string, collections: string[]) => {
    const count = (counts.get(name) ?? 0) + 1;
    counts.set(name, count);
    lists.push({ key: count === 1 ? name : `${name}@${count}`, collections });
  };
  const collectionsFor = (values: string[]) => values.length > 0
    ? [...collectionIds].filter(([, ids]) => values.every(value => ids.has(value))).map(([key]) => key)
    : [];
  walk(source, (node: ts.Node) => {
    if (isSerializationFile(source.fileName) && ts.isCallExpression(node) &&
        (zodCall(node, 'enum') || zodCall(node, 'literal') || (zodCall(node, 'union') && literalUnion(node.arguments[0])))) {
      if (schemaPayloads.has(node)) return;
      const argument = node.arguments[0] && unwrap(node.arguments[0]);
      const collections = argument ? collectionsFor(stringMembers(argument)) : [];
      add(ownerName(node), collections);
      if (argument) schemaPayloads.add(argument);
      if (zodCall(node, 'union') && argument) {
        walk(argument, (child: ts.Node) => { if (zodCall(child, 'literal')) schemaPayloads.add(child); });
      }
      return;
    }
    if ((ts.isTypeAliasDeclaration(node) || ts.isVariableDeclaration(node)) && ts.isIdentifier(node.name) && names?.has(node.name.text)) {
      const value = ts.isTypeAliasDeclaration(node) ? node.type : node.initializer && unwrap(node.initializer);
      if (!value || !isNamedListValue(value)) return;
      add(node.name.text, collectionsFor(stringMembers(value)));
      schemaPayloads.add(value);
      return;
    }
    const collections = collectionsFor(stringMembers(node));
    if (collections.length > 0 && !schemaPayloads.has(node)) add(ownerName(node), collections);
  });
  return lists;
}

type ConstantEntry = {
  reason: string | { parameter: string } | { planned: string };
  note?: string;
};
type ListEntry = { platform: string } | { collection: string; opens: string };
const fixedReasons = new Set(['maths', 'physics', 'unit', 'platform-proven-limit', 'not-construction']);

export function constantClassificationIssues(file: string, exports: string[], entries: Record<string, ConstantEntry>,
  allowedPlanned: string[], parameters: ReadonlySet<string>, tasks: ReadonlySet<string>): string[] {
  const issues = [];
  const found = new Set(exports);
  const planned = [];
  for (const name of exports) {
    if (!Object.hasOwn(entries, name)) {
      issues.push(`${file}#${name}: register a parameter or classify this export with a reason in scripts/fixed-constants.json.`);
    }
  }
  for (const [name, entry] of Object.entries(entries)) {
    const key = `${file}#${name}`;
    if (!found.has(name)) issues.push(`${key}: numeric export is gone. Remove its classification from scripts/fixed-constants.json.`);
    const reason = entry.reason;
    if (reason && typeof reason === 'object' && 'parameter' in reason && Object.keys(reason).length === 1) {
      if (!parameters.has(reason.parameter)) issues.push(`${key}: unknown parameter "${reason.parameter}". Use a key from PARAMETERS.`);
      continue;
    }
    if (reason && typeof reason === 'object' && 'planned' in reason && Object.keys(reason).length === 1) {
      planned.push(name);
      if (!tasks.has(reason.planned)) issues.push(`${key}: unknown task "${reason.planned}". Use a task id from scripts/architecture/task-ids.json.`);
    } else if (typeof reason !== 'string' || !fixedReasons.has(reason)) {
      issues.push(`${key}: choose a supported reason: ${[...fixedReasons].join(', ')}, or { parameter } or { planned }.`);
    }
    if (!entry.note?.trim()) issues.push(`${key}: explain the classification in a note in scripts/fixed-constants.json.`);
  }
  for (const name of excessKeys(planned, allowedPlanned)) {
    issues.push(`${file}#${name}: planned constant added. Register a parameter or use a fixed reason with a note.`);
  }
  return issues;
}

// These legacy lists have owners in the plan while their collections, methods or parameter remain unopened.
const migrationOwners = new Map([
  ['back-methods', 'B58'],
  ['cargo-baskets', 'B21'],
  ['joint-methods', 'B58'],
]);

export function listClassificationIssues(file: string, lists: ClosedList[], entries: Record<string, ListEntry>,
  allowedCollections: string[], tasks: ReadonlySet<string>, registeredCollections: CollectionIds): string[] {
  const issues = [];
  const found = new Set(lists.map(({ key }) => key));
  const collectionEntries = [];
  for (const { key, collections } of lists) {
    if (!Object.hasOwn(entries, key)) {
      issues.push(`${file}#${key}: use a registered collection or classify the list in scripts/closed-lists.json with a platform reason.`);
    } else if (collections.length > 0) {
      const entry = entries[key]!;
      if ('collection' in entry && !collections.includes(entry.collection)) {
        issues.push(`${file}#${key}: use a matching collection in scripts/closed-lists.json (${collections.join(', ')}).`);
      }
    }
  }
  for (const [key, entry] of Object.entries(entries)) {
    const location = `${file}#${key}`;
    if (!found.has(key)) issues.push(`${location}: list is gone. Remove its classification from scripts/closed-lists.json.`);
    if ('collection' in entry && !('platform' in entry)) {
      collectionEntries.push(key);
      if (!registeredCollections.has(entry.collection)) {
        const owner = migrationOwners.get(entry.collection);
        if (!owner) {
          issues.push(`${location}: unknown collection "${entry.collection}". Use a key from COLLECTIONS or the recorded migration owner.`);
        } else if (entry.opens !== owner) {
          issues.push(`${location}: "${entry.collection}" is assigned to ${owner}. Set opens to ${owner}.`);
        }
      }
      if (!tasks.has(entry.opens)) issues.push(`${location}: unknown task "${entry.opens}". Use a task id from scripts/architecture/task-ids.json.`);
    } else if (!('platform' in entry) || 'collection' in entry || !entry.platform.trim()) {
      issues.push(`${location}: explain the platform reason or identify the collection and task in scripts/closed-lists.json.`);
    }
  }
  for (const key of excessKeys(collectionEntries, allowedCollections)) {
    issues.push(`${file}#${key}: closed collection list added. Read the choices from the collection and accept catalog item IDs.`);
  }
  return issues;
}
