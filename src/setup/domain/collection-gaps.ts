import { platformEntries, type AnyCollection } from '../../catalogue/domain/collection-registry';
import { newDesignOf } from '../../furniture/domain/catalog/new-designs';
import { NOT_STATED, isProfileRecord } from './profile-shape';
import { resolvingContext } from '../../catalogue/domain/resolving-context';
import type { FieldProblem } from '../../catalogue/domain/construction/field-descriptors';
import type { FurnitureModule } from '../../furniture/domain/furniture';
import type { KnownItems } from '../../catalogue/domain/known-items';

/**
 * What one collection's choices in a profile leave unstated (B91). Apart from the whole profile's check
 * (profile-completeness.ts), so that resolving a collection does not load it.
 */

const newItem = (id: string) => `"${id}" is a new platform item; add it to allow or declined`;

type Record_ = Readonly<Record<string, unknown>>;
export const recordOf = (value: unknown): Record_ | undefined => isProfileRecord(value) ? value : undefined;
export const stringsOf = (value: unknown): readonly unknown[] => Array.isArray(value) ? value : [];

/** One collection's gaps, at paths relative to it: its offer lists, the platform items neither lists, its slot defaults.
 * `known`: the items a slot's platform default is read with. */
export function collectionGaps(collection: AnyCollection, value: unknown, kinds: readonly FurnitureModule[], known: KnownItems): FieldProblem[] {
  const choice = recordOf(value);
  const offer = collection.offer !== false;
  if (!choice) return value === undefined && (offer || collection.slots.length) ? [{ path: '', message: NOT_STATED }] : [];
  const problems: FieldProblem[] = [];
  const platform = platformEntries(collection);
  if (offer) {
    for (const list of ['allow', 'declined'] as const) if (choice[list] === undefined) problems.push({ path: list, message: NOT_STATED });
    const listed = new Set([...stringsOf(choice['allow']), ...stringsOf(choice['declined'])]);
    for (const { id } of platform) if (!listed.has(id)) problems.push({ path: '', message: newItem(id) });
  }
  const allowed = new Set(stringsOf(choice['allow'])), retired = new Set(stringsOf(choice['retired']));
  const ownOffered = stringsOf(choice['own']).length > 0;
  const defaults = recordOf(choice['defaults']) ?? {};
  // Only a slot that can take a default: one stamped on a piece, or read when one is made.
  for (const slot of collection.slots.filter(slot => slot.assign || slot.readAtCreation)) {
    const perKind = recordOf(defaults[slot.key]) ?? {};
    // An optional slot needs a default only where the business offers an item it accepts (an own item may be one).
    const needed = !slot.optional || ownOffered
      || platform.some(entry => allowed.has(entry.id) && !retired.has(entry.id) && (slot.accepts?.(entry.item) ?? true));
    for (const module of needed ? kinds : []) {
      if (!slot.kinds(module.key) || Object.hasOwn(perKind, module.key)) continue;
      if (slot.platformDefault(newDesignOf(module, known), resolvingContext(known)) === undefined) continue;
      problems.push({ path: `defaults.${slot.key}.${module.key}`, message: NOT_STATED });
    }
  }
  return problems;
}
