import type { FieldProblem } from '../../catalogue/domain/construction/field-descriptors';

export function isProfileRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export const unexpectedKeys = (values: object, keys: readonly string[]): FieldProblem[] =>
  Object.keys(values).filter(key => !keys.includes(key)).map(path => ({ path, message: 'unknown key' }));

/** What a setting a profile leaves out is told (B91: every profile states every setting). */
export const NOT_STATED = 'is not stated: a profile states every setting';

export const objectProblem = (path = ''): FieldProblem => ({ path, message: 'must be an object' });

export function prefixProblems(prefix: string, problems: readonly FieldProblem[]): FieldProblem[] {
  return problems.map(({ path, message }) => ({
    path: path ? `${prefix}${path.startsWith('[') ? '' : '.'}${path}` : prefix,
    message,
  }));
}
