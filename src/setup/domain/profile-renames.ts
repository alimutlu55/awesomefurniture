import type { FieldProblem } from '../../catalogue/domain/construction/field-descriptors';
import { isProfileRecord } from './profile-shape';

export interface ProfileRenames {
  readonly value: unknown;
  readonly problems: readonly FieldProblem[];
}

/** Copy a record on its first move. Values carry through untouched. */
export function renameKeys(
  raw: unknown, entries: readonly { readonly key: string; readonly formerKeys?: readonly string[] }[],
): ProfileRenames {
  const problems: FieldProblem[] = [];
  if (!isProfileRecord(raw)) return { value: raw, problems };

  let values = raw;
  for (const { key, formerKeys } of entries) {
    for (const former of formerKeys ?? []) {
      if (!Object.hasOwn(values, former)) continue;
      if (Object.hasOwn(values, key)) {
        problems.push({ path: former, message: `renamed to ${key}; keep one` });
        // Keep the current value for validation and avoid a second error for the former key.
        values = { ...values };
      } else {
        values = { ...values, [key]: values[former] };
      }
      delete values[former];
    }
  }
  return { value: values, problems };
}
