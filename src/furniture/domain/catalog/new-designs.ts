import type { MethodRegistry } from '../../../catalogue/domain/construction/method-registry';
import type { Parameter } from '../construction/parameter-registry';
import { withEachMethod } from '../construction/piece-methods';
import type { FurnitureModule } from '../furniture-module';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

import type { KnownItems } from '../../../catalogue/domain/known-items';
import { resolvingContext } from '../../../catalogue/domain/resolving-context';
/**
 * A kind's new pieces, made once per profile check or resolve (B91): slot defaults, parameter starts and the catalog checks
 * each ask for them, many times over. Only while `withNewDesigns` runs; outside it, every call makes fresh pieces. The
 * pieces are frozen, so nothing that reads them can change what the next reader sees.
 */

interface Made {
  one?: EditorDesign;
  all?: readonly EditorDesign[];
  built?: Map<MethodRegistry, readonly EditorDesign[]>;
  /** For each registry, the first of those pieces a parameter applies to (null: none), by what it applies to: the parameters
   * of one size kind ask the same of a piece. */
  first?: Map<MethodRegistry, Map<Parameter['appliesTo'], EditorDesign | null>>;
}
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
export function newDesignOf(module: FurnitureModule, known: KnownItems): EditorDesign {
  const entry = memo(module);
  if (!entry) return module.newDesign(resolvingContext(known));
  return entry.one ??= deepFreeze(module.newDesign(resolvingContext(known)));
}

/** `module.newDesigns()`, made once per run. */
export function newDesignsOf(module: FurnitureModule, known: KnownItems): readonly EditorDesign[] {
  const entry = memo(module);
  if (!entry) return module.newDesigns(resolvingContext(known));
  return entry.all ??= deepFreeze(module.newDesigns(resolvingContext(known)));
}

/** Every way a kind's new pieces could be built: each new piece as it is, then with each method of each family that
 * applies to it (`withEachMethod`), made once per run and registry. */
export function newDesignsWithMethodsOf(module: FurnitureModule, methods: MethodRegistry, known: KnownItems): readonly EditorDesign[] {
  const entry = memo(module);
  const make = (known: KnownItems) => newDesignsOf(module, known).flatMap(design => withEachMethod(design, methods));
  if (!entry) return make(known);
  entry.built ??= new Map();
  if (!entry.built.has(methods)) entry.built.set(methods, deepFreeze(make(known)));
  return entry.built.get(methods)!;
}

/** The first way a kind's new piece could be built (`newDesignsWithMethodsOf`) that `parameter` applies to, undefined when
 * it applies to none: asked once per run and registry, however many checks ask it. */
export function firstNewDesignFor(parameter: Parameter, module: FurnitureModule, methods: MethodRegistry, known: KnownItems): EditorDesign | undefined {
  const find = (known: KnownItems) => newDesignsWithMethodsOf(module, methods, known).find(design => parameter.appliesTo(design, resolvingContext(known))) ?? null;
  const entry = memo(module);
  if (!entry) return find(known) ?? undefined;
  entry.first ??= new Map();
  const byRule = entry.first.get(methods) ?? new Map<Parameter['appliesTo'], EditorDesign | null>(), rule = parameter.appliesTo;
  entry.first.set(methods, byRule);
  if (!byRule.has(rule)) byRule.set(rule, find(known));
  return byRule.get(rule) ?? undefined;
}
