import type { FurnitureModule } from '../furniture/furniture-module';
import type { EditorDesign } from '../wardrobe/editor-design';

/**
 * A kind's new pieces, made once per profile check or resolve (B91): slot defaults, parameter starts and the catalog checks
 * each ask for them, many times over. Only while `withNewDesigns` runs; outside it, every call makes fresh pieces. The
 * pieces are frozen, so nothing that reads them can change what the next reader sees.
 */

interface Made { one?: EditorDesign; all?: readonly EditorDesign[] }
let made: Map<FurnitureModule, Made> | undefined;

function deepFreeze<V>(value: V): V {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}

/** Runs `run` with each kind's new pieces made once. Nested runs share the outer one's. */
export function withNewDesigns<T>(run: () => T): T {
  if (made) return run();
  made = new Map();
  try {
    return run();
  } finally {
    made = undefined;
  }
}

const memo = (module: FurnitureModule): Made | undefined => {
  if (!made) return undefined;
  if (!made.has(module)) made.set(module, {});
  return made.get(module);
};

/** `module.newDesign()`, made once per run. */
export function newDesignOf(module: FurnitureModule): EditorDesign {
  const entry = memo(module);
  if (!entry) return module.newDesign();
  return entry.one ??= deepFreeze(module.newDesign());
}

/** `module.newDesigns()`, made once per run. */
export function newDesignsOf(module: FurnitureModule): readonly EditorDesign[] {
  const entry = memo(module);
  if (!entry) return module.newDesigns();
  return entry.all ??= deepFreeze(module.newDesigns());
}
