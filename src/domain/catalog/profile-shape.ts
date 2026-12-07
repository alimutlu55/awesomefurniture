import type { FieldProblem } from '../construction/field-descriptors';

export function isProfileRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export const unexpectedKeys = (values: object, keys: readonly string[]): FieldProblem[] =>
  Object.keys(values).filter(key => !keys.includes(key)).map(path => ({ path, message: 'unknown key' }));

export const objectProblem = (path = ''): FieldProblem => ({ path, message: 'must be an object' });

export function prefixProblems(prefix: string, problems: readonly FieldProblem[]): FieldProblem[] {
  return problems.map(({ path, message }) => ({
    path: path ? `${prefix}${path.startsWith('[') ? '' : '.'}${path}` : prefix,
    message,
  }));
}
