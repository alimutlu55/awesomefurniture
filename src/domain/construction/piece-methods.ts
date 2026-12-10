import { furnitureModule } from '../furniture/furniture';
import type { FurnitureDesign } from '../furniture/furniture-module';
import { constructionOf, type Construction } from '../make/make-construction';
import type { ParameterLimit } from './parameter-limit';
import { familyDefault, type MethodRegistry } from './method-registry';
import { METHODS } from './methods';

/** What `pieceMethods` reads of a piece: its kind and its saved construction. */
export type MethodDesign = Pick<FurnitureDesign, 'product'> & { readonly construction?: Partial<Construction> | undefined };

const NONE: Readonly<Record<string, string>> = Object.freeze({});

/**
 * The piece's method in each family that applies to its kind: the one it saved, else the family's default for its kind
 * (B26). Beside `pieceConstruction`, which keeps only parameter numbers. A saved method the registry does not know reads
 * as the default. With no family registered it is empty.
 */
export function pieceMethods(design: MethodDesign, registry: MethodRegistry = METHODS): Readonly<Record<string, string>> {
  if (!registry.families.length) return NONE;
  const module = furnitureModule(design), saved = design.construction?.methods;
  const chosen: Record<string, string> = {};
  for (const family of registry.families) {
    if (!family.appliesTo(module)) continue;
    const own = saved && Object.hasOwn(saved, family.key) ? saved[family.key] : undefined;
    const method = own !== undefined && registry.isMethod(family.key, own) ? own : familyDefault(family, module.key);
    if (method !== undefined) chosen[family.key] = method;
  }
  return Object.freeze(chosen);
}

/** The piece with `method` saved as its own in `family`, its other saved choices kept. */
export function withMethod<Design extends MethodDesign>(design: Design, family: string, method: string): Design {
  const construction = constructionOf(design);
  return { ...design, construction: { ...construction, methods: { ...construction.methods, [family]: method } } };
}

/** The piece as it is, then with each method of each family that applies to its kind: every way it could be built. */
export function withEachMethod<Design extends MethodDesign>(design: Design, registry: MethodRegistry = METHODS): Design[] {
  if (!registry.families.length) return [design];
  const module = furnitureModule(design);
  return [design, ...registry.families.filter(family => family.appliesTo(module))
    .flatMap(family => registry.methodsOf(family.key).map(method => withMethod(design, family.key, method.key)))];
}

/** Every `HARDWARE` key the piece's methods declare, in family order, each once. B28 wires them into the hardware lists. */
export function methodHardware(design: MethodDesign, registry: MethodRegistry = METHODS): readonly string[] {
  const keys = Object.entries(pieceMethods(design, registry)).flatMap(([family, key]) => registry.method(family, key).hardware);
  return Object.freeze([...new Set(keys)]);
}

/** The parameter limits the piece's methods declare, by parameter key (a later family's wins on a shared key). B28 wires
 * them into the limit checks. */
export function methodLimits(design: MethodDesign, registry: MethodRegistry = METHODS): Readonly<Record<string, ParameterLimit>> {
  const limits = Object.entries(pieceMethods(design, registry)).map(([family, key]) => registry.method(family, key).limits);
  return Object.freeze(Object.assign({}, ...limits) as Record<string, ParameterLimit>);
}
