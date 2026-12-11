import { furnitureModule } from '../furniture/furniture';
import type { FurnitureDesign } from '../furniture/furniture-module';
import { constructionOf, type Construction } from '../make/make-construction';
import type { EditorDesign } from '../wardrobe/editor-design';
import type { ParameterLimit } from './parameter-limit';
import { familyBuilds, familyDefault, type Method, type MethodRegistry } from './method-registry';
import { METHODS } from './methods';

/** What `pieceMethods` reads of a piece: its kind and its saved construction. */
export type MethodDesign = Pick<FurnitureDesign, 'product'> & { readonly construction?: Partial<Construction> | undefined };

const NONE: Readonly<Record<string, string>> = Object.freeze({});

/**
 * The piece's method in each family that applies to its kind: the one it saved, else the family's default for its kind
 * (B26). Beside `pieceConstruction`, which keeps only parameter numbers. A saved method the registry does not know, or one
 * that does not apply to the piece's kind (B28: a frame under a kitchen unit), reads as the default. With no family
 * registered it is empty.
 */
export function pieceMethods(design: MethodDesign, registry: MethodRegistry = METHODS): Readonly<Record<string, string>> {
  if (!registry.families.length) return NONE;
  const module = furnitureModule(design), saved = design.construction?.methods;
  const chosen: Record<string, string> = {};
  for (const family of registry.families) {
    if (!family.appliesTo(module)) continue;
    const own = saved && Object.hasOwn(saved, family.key) ? saved[family.key] : undefined;
    const usable = own !== undefined && registry.isMethod(family.key, own) && registry.applies(registry.method(family.key, own), module);
    const method = usable ? own : familyDefault(family, module.key);
    if (method !== undefined) chosen[family.key] = method;
  }
  return Object.freeze(chosen);
}

/** The piece with `method` saved as its own in `family`, its other saved choices kept. */
export function withMethod<Design extends MethodDesign>(design: Design, family: string, method: string): Design {
  const construction = constructionOf(design);
  return { ...design, construction: { ...construction, methods: { ...construction.methods, [family]: method } } };
}

/** The piece as it is, then with each method of each family that applies to its kind and can build it: every way it
 * could be built. */
export function withEachMethod<Design extends MethodDesign>(design: Design, registry: MethodRegistry = METHODS): Design[] {
  if (!registry.families.length) return [design];
  const module = furnitureModule(design);
  return [design, ...registry.families.filter(family => family.appliesTo(module))
    .flatMap(family => registry.methodsOf(family.key).filter(method => registry.applies(method, module))
      .map(method => withMethod(design, family.key, method.key)))];
}

/** The piece's methods in the families whose part it builds now (`MethodFamily.builds`), in family order: what its
 * hardware, its parts and its 3D model come from. */
export function builtMethods(design: EditorDesign, registry: MethodRegistry = METHODS): readonly Method[] {
  return Object.entries(pieceMethods(design, registry))
    .filter(([family]) => familyBuilds(registry.family(family), design))
    .map(([family, key]) => registry.method(family, key));
}

/** Every `HARDWARE` key the piece's methods declare, in family order, each once, leaving out a family the piece does not
 * build (a kitchen unit on a 0 cm plinth lists no leg). */
export function methodHardware(design: EditorDesign, registry: MethodRegistry = METHODS): readonly string[] {
  const keys = builtMethods(design, registry).flatMap(method => method.hardware);
  return Object.freeze([...new Set(keys)]);
}

/** Whether one of the piece's methods declares the parameter `key` as its own (the legs' `plinthSetback`). Reads the
 * method registry only, never the parameter registry. */
export function methodDeclares(design: MethodDesign, key: string, registry: MethodRegistry = METHODS): boolean {
  return Object.entries(pieceMethods(design, registry)).some(([family, method]) => registry.method(family, method).parameters.includes(key));
}

/** The parameter limits the piece's methods declare, by parameter key (a later family's wins on a shared key).
 * `rangeForParameter` narrows a piece's range by them (`methodLimitFor`). */
export function methodLimits(design: MethodDesign, registry: MethodRegistry = METHODS): Readonly<Record<string, ParameterLimit>> {
  const limits = Object.entries(pieceMethods(design, registry)).map(([family, key]) => registry.method(family, key).limits);
  return Object.freeze(Object.assign({}, ...limits) as Record<string, ParameterLimit>);
}

/** The limit the piece's methods put on parameter `key`, with the label of the method that puts it (a later family's
 * wins, as in `methodLimits`), or undefined. */
export function methodLimitFor(design: MethodDesign, key: string, registry: MethodRegistry = METHODS):
  { readonly limit: ParameterLimit; readonly label: string } | undefined {
  let found: { limit: ParameterLimit; label: string } | undefined;
  for (const [family, method] of Object.entries(pieceMethods(design, registry))) {
    const entry = registry.method(family, method);
    if (Object.hasOwn(entry.limits, key)) found = { limit: entry.limits[key]!, label: entry.label };
  }
  return found;
}
