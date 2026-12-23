import type { FurnitureTraits } from '../furniture/furniture-traits';
import type { EditorDesign } from '../wardrobe/editor-design';
import type { ParameterLimit } from './parameter-limit';

/**
 * The method registry: each choice about how a piece is built is a **family** (on a plinth or on legs; how the carcass
 * is joined), and each way of making that choice is one **method** entry. A business allows some methods of a family
 * and picks a default per kind (the profile's `methods` section); a piece saves its own (`construction.methods`). The
 * platform's families are gathered in `methods.ts`; a test binds its own.
 */

export interface MethodFamilyDefinition<Key extends string = string> {
  readonly key: Key;
  readonly label: string;
  /** The furniture kinds the family is chosen for, asked of the kind's traits (never a hand-written list). */
  readonly appliesTo: (traits: FurnitureTraits) => boolean;
  /** Whether the piece builds the family's part now (a wall unit, a fixture or a piece on a 0 cm plinth has no base).
   * Default: always. The piece still has its method (its limits and parameters apply while it could set them), but its
   * hardware, its 3D model and its parts (`METHOD_PARTS`) are left out of a family the piece does not build. */
  readonly builds?: ((design: EditorDesign) => boolean) | undefined;
  /** The method a piece gets when no business chose one: one key for every kind, or one per kind. */
  readonly default: string | Readonly<Record<string, string>>;
  /** The construction field a piece saves its method in when the family's choice was saved before method families
   * existed (the joints, the back): read and written there, never in `construction.methods`, so no saved piece changes. */
  readonly savedAs?: SavedMethodField | undefined;
  /** A person chooses the piece's method in Make (and an agent in a spec's `methods`), among those the business offers.
   * Absent: the business's default decides, or a tool of its own (rounded corners in Sketch). */
  readonly inMake?: boolean | undefined;
}

/** The construction fields a family may keep its choice in (`MethodFamilyDefinition.savedAs`). */
export type SavedMethodField = 'joints' | 'back';

export type MethodFamily<Key extends string = string> = Readonly<MethodFamilyDefinition<Key>>;

export interface MethodDefinition<Family extends string = string, Key extends string = string> {
  readonly family: Family;
  readonly key: Key;
  readonly label: string;
  /** A one-word name for a narrow switch (Make's Joints and Back), when the label is longer. */
  readonly short?: string | undefined;
  /** An asset path for the method's card, when it has one. */
  readonly picture?: string | undefined;
  /** The kinds the method can build, asked of the kind's traits. Default: every kind its family applies to. A saved
   * method that does not apply to the piece's kind reads as the family's default. */
  readonly appliesTo?: ((traits: FurnitureTraits) => boolean) | undefined;
  /** The key the viewport draws it through (`METHOD_MODELS`, presentation/viewport/method-models.ts). */
  readonly model3d: string;
  /** The key of its builder in `METHOD_PARTS` (make/method-parts.ts): where the sides start, the boards and the Make
   * fittings it adds to a piece. None for a method that adds no part. */
  readonly parts?: string | undefined;
  /** Keys in the parameter registry that apply to a piece only while this method is the piece's. */
  readonly parameters?: readonly string[] | undefined;
  /** Keys in `HARDWARE` the method fits. */
  readonly hardware?: readonly string[] | undefined;
  /** Limits the method puts on parameters, by parameter key. */
  readonly limits?: Readonly<Record<string, ParameterLimit>> | undefined;
  /** B85: the hardware whose height limits a parameter, parameter key → a `HARDWARE` key in `hardware`. While the method
   * is the piece's, the piece's variant of that hardware limits the parameter to its `heightMm` (in the
   * parameter's unit), named by the variant; a variant with no height limits nothing. */
  readonly hardwareLimits?: Readonly<Record<string, string>> | undefined;
  /** Why the method cannot build this piece, or nothing when it can (a rail top needs a worktop over it; sides through
   * need a flat top). Where it cannot, the piece is built by its family's default and keeps its saved choice, so the
   * method comes back when the piece changes back (`builtMethods`). A family's default never declares it. */
  readonly cannotBuild?: ((design: EditorDesign) => string | undefined) | undefined;
  /** The methods of other families it is built with, by family key (a mitred corner is held only by a connector made for
   * a mitre). Where the piece's method in that family is another, the method is not built (`methodRefusal`). A family's
   * default never declares it. */
  readonly needs?: Readonly<Record<string, readonly string[]>> | undefined;
}

export type Method<Family extends string = string, Key extends string = string> = Readonly<Omit<MethodDefinition<Family, Key>,
  'parameters' | 'hardware' | 'limits' | 'hardwareLimits' | 'needs'>> & {
  readonly parameters: readonly string[];
  readonly hardware: readonly string[];
  readonly limits: Readonly<Record<string, ParameterLimit>>;
  readonly hardwareLimits: Readonly<Record<string, string>>;
  readonly needs: Readonly<Record<string, readonly string[]>>;
};

const KEY_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export function defineMethodFamily<const Key extends string>(definition: MethodFamilyDefinition<Key>): MethodFamily<Key> {
  const { key, label } = definition;
  if (!KEY_PATTERN.test(key)) throw new Error(`Method family ${key}: its key must be kebab-case`);
  if (!label.trim()) throw new Error(`Method family ${key}: it needs a label`);
  const defaults = typeof definition.default === 'string' ? definition.default : Object.freeze({ ...definition.default });
  if (typeof defaults !== 'string' && !Object.keys(defaults).length) throw new Error(`Method family ${key}: it needs a default`);
  return Object.freeze({ ...definition, default: defaults });
}

export function defineMethod<const Family extends string, const Key extends string>(
  definition: MethodDefinition<Family, Key>,
): Method<Family, Key> {
  const { family, key, label, model3d } = definition;
  const name = `Method ${family}/${key}`;
  if (!KEY_PATTERN.test(key)) throw new Error(`${name}: its key must be kebab-case`);
  if (!label.trim()) throw new Error(`${name}: it needs a label`);
  if (!model3d.trim()) throw new Error(`${name}: it needs a 3D model key`);
  if (definition.parts !== undefined && !definition.parts.trim()) throw new Error(`${name}: its parts key is empty`);
  const parameters = [...(definition.parameters ?? [])], hardware = [...(definition.hardware ?? [])];
  if (new Set(parameters).size !== parameters.length) throw new Error(`${name}: a parameter is named twice`);
  if (new Set(hardware).size !== hardware.length) throw new Error(`${name}: a hardware key is named twice`);
  const hardwareLimits = { ...(definition.hardwareLimits ?? {}) };
  for (const [parameter, key] of Object.entries(hardwareLimits)) {
    if (!hardware.includes(key)) throw new Error(`${name}: ${parameter} is limited by ${key}, which is not one of its hardware`);
  }
  const needs = Object.fromEntries(Object.entries(definition.needs ?? {}).map(([other, keys]) => {
    if (other === family) throw new Error(`${name}: it needs a method of its own family`);
    if (!keys.length) throw new Error(`${name}: it needs at least one method of ${other}`);
    return [other, Object.freeze([...keys])];
  }));
  return Object.freeze({
    ...definition,
    parameters: Object.freeze(parameters),
    hardware: Object.freeze(hardware),
    limits: Object.freeze({ ...(definition.limits ?? {}) }),
    hardwareLimits: Object.freeze(hardwareLimits),
    needs: Object.freeze(needs),
  });
}

/**
 * A family's methods, each written once with what the family's own readers need of it (`making`: how a joint closes,
 * how a back is fixed): `methods` for the registry and `making` by method key, so a new method is one entry and never a
 * second list beside it.
 */
export function methodsWithMaking<const Family extends string, Making extends object>(
  entries: readonly (MethodDefinition<Family> & { readonly making: Making })[],
): { readonly methods: readonly Method<Family>[]; readonly making: Readonly<Record<string, Readonly<Making>>> } {
  const methods = entries.map(({ making, ...definition }) => (void making, defineMethod(definition)));
  const making = Object.freeze(Object.fromEntries(entries.map(entry => [entry.key, Object.freeze({ ...entry.making })])));
  return { methods: Object.freeze(methods), making };
}

/** The method a piece of `kind` gets from the family when no business chose one, if the family names one for it. */
export function familyDefault(family: MethodFamily, kind: string): string | undefined {
  return typeof family.default === 'string' ? family.default : Object.hasOwn(family.default, kind) ? family.default[kind] : undefined;
}

/** Whether `method` can build a piece of the kind with these `traits`: its family applies to the kind, and so does the method. */
export function methodApplies(family: MethodFamily, method: Method, traits: FurnitureTraits): boolean {
  return family.appliesTo(traits) && (method.appliesTo?.(traits) ?? true);
}

/** Whether the piece builds `family`'s part now (`MethodFamily.builds`, always when the family leaves it out). */
export const familyBuilds = (family: MethodFamily, design: EditorDesign): boolean => family.builds?.(design) ?? true;

/**
 * Lookups over a list of families and their methods. `methods.ts` binds the platform's lists; a test binds its own.
 * Given the kinds of furniture (`FURNITURE`), it also refuses a family whose default for a kind is a method that does not
 * apply to that kind. `methods.ts` cannot pass them while modules load (the furniture modules import the plinth's
 * readers, which read `METHODS`), so `methods.test.ts` checks the platform's registry with them.
 */
export function methodRegistry(families: readonly MethodFamily[], methods: readonly Method[], kinds: readonly FurnitureTraits[] = []) {
  const familyKeys = families.map(family => family.key);
  if (new Set(familyKeys).size !== familyKeys.length) throw new Error('Two method families share a key');
  const byFamily = new Map(families.map(family => [family.key, [] as Method[]]));
  for (const method of methods) {
    const list = byFamily.get(method.family);
    if (!list) throw new Error(`Method ${method.family}/${method.key}: unknown family ${method.family}`);
    if (list.some(other => other.key === method.key)) throw new Error(`Two methods of ${method.family} share the key ${method.key}`);
    list.push(method);
  }
  for (const family of families) {
    const own = byFamily.get(family.key)!;
    const defaults = typeof family.default === 'string' ? [family.default] : Object.values(family.default);
    for (const key of defaults) {
      const method = own.find(entry => entry.key === key);
      if (!method) throw new Error(`Method family ${family.key}: its default ${key} is not one of its methods`);
      // What a piece falls back to when its own method cannot build it: the default builds every piece it applies to.
      if (method.cannotBuild || Object.keys(method.needs).length) {
        throw new Error(`Method family ${family.key}: its default ${key} must build every piece (no cannotBuild, no needs)`);
      }
    }
    for (const traits of kinds.filter(kind => family.appliesTo(kind))) {
      const key = familyDefault(family, traits.key), method = own.find(entry => entry.key === key);
      if (method && !methodApplies(family, method, traits)) {
        throw new Error(`Method family ${family.key}: its default ${key} for ${traits.key} does not apply to ${traits.key}`);
      }
    }
  }
  const fields = families.flatMap(family => family.savedAs ? [family.savedAs] : []);
  if (new Set(fields).size !== fields.length) throw new Error('Two method families are saved in the same field');
  for (const method of methods) {
    for (const [other, keys] of Object.entries(method.needs)) {
      const list = byFamily.get(other);
      if (!list) throw new Error(`Method ${method.family}/${method.key}: it needs unknown family ${other}`);
      for (const key of keys) {
        if (!list.some(entry => entry.key === key)) throw new Error(`Method ${method.family}/${method.key}: it needs unknown method ${other}/${key}`);
      }
    }
  }
  const frozen = new Map([...byFamily].map(([key, list]) => [key, Object.freeze(list)]));

  const family = (key: string): MethodFamily => {
    const found = families.find(entry => entry.key === key);
    if (!found) throw new Error(`Unknown method family ${key}`);
    return found;
  };
  const isMethod = (familyKey: string, key: string) => frozen.get(familyKey)?.some(method => method.key === key) ?? false;
  const method = (familyKey: string, key: string): Method => {
    const found = frozen.get(familyKey)?.find(entry => entry.key === key);
    if (!found) throw new Error(`Unknown method ${familyKey}/${key}`);
    return found;
  };
  const methodsOf = (familyKey: string): readonly Method[] => {
    family(familyKey);
    return frozen.get(familyKey)!;
  };
  /** Whether the method can build a piece of the kind with these `traits` (`methodApplies`). */
  const applies = (entry: Method, traits: FurnitureTraits) => methodApplies(family(entry.family), entry, traits);
  return Object.freeze({
    families: Object.freeze([...families]),
    methods: Object.freeze([...methods]),
    family, method, methodsOf, isMethod, applies,
    isFamily: (key: string) => frozen.has(key),
  });
}

export type MethodRegistry = ReturnType<typeof methodRegistry>;
