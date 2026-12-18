import type { MethodRegistry } from '../construction/method-registry';
import type { Parameter } from '../construction/parameter-registry';
import { withEachMethod } from '../construction/piece-methods';
import type { FurnitureModule } from '../furniture/furniture-module';
import type { EditorDesign } from '../wardrobe/editor-design';

/**
 * A kind's new pieces, made once per profile check or resolve (B91): slot defaults, parameter starts and the catalog checks
 * each ask for them, many times over. Only while `withNewDesigns` runs; outside it, every call makes fresh pieces. The
 * pieces are frozen, so nothing that reads them can change what the next reader sees.
 */

interface Made {
  one?: EditorDesign;
  all?: readonly EditorDesign[];
  built?: Map<MethodRegistry, readonly EditorDesign[]>;
  /** For each registry and parameter, the first of those pieces it applies to (null: none). */
  first?: Map<MethodRegistry, Map<Parameter, EditorDesign | null>>;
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

/** Every way a kind's new pieces could be built: each new piece as it is, then with each method of each family that
 * applies to it (`withEachMethod`), made once per run and registry. */
export function newDesignsWithMethodsOf(module: FurnitureModule, methods: MethodRegistry): readonly EditorDesign[] {
  const entry = memo(module);
  const make = () => newDesignsOf(module).flatMap(design => withEachMethod(design, methods));
  if (!entry) return make();
  entry.built ??= new Map();
  if (!entry.built.has(methods)) entry.built.set(methods, deepFreeze(make()));
  return entry.built.get(methods)!;
}

/** The first way a kind's new piece could be built (`newDesignsWithMethodsOf`) that `parameter` applies to, undefined when
 * it applies to none: asked once per run and registry, however many checks ask it. */
export function firstNewDesignFor(parameter: Parameter, module: FurnitureModule, methods: MethodRegistry): EditorDesign | undefined {
  const find = () => newDesignsWithMethodsOf(module, methods).find(design => parameter.appliesTo(design)) ?? null;
  const entry = memo(module);
  if (!entry) return find() ?? undefined;
  entry.first ??= new Map();
  const byParameter = entry.first.get(methods) ?? new Map<Parameter, EditorDesign | null>();
  entry.first.set(methods, byParameter);
  if (!byParameter.has(parameter)) byParameter.set(parameter, find());
  return byParameter.get(parameter) ?? undefined;
}
