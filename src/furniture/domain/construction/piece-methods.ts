import type { ResolvedMethods } from '../../../catalogue/domain/resolved-catalog';
import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import { type FurnitureDesign, furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import { hardware } from '../../../catalogue/domain/hardware/hardware-registry';
import type { HardwareEntry, HardwareVariantSpec } from '../../../catalogue/domain/hardware/hardware-types';
import { pieceVariant, type HardwareChoiceDesign } from '../../../catalogue/domain/hardware/piece-variants';
import { type Construction } from '../../../design/domain/make/make-construction';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { ParameterLimit } from '../../../catalogue/domain/construction/parameter-limit';
import { familyBuilds, familyDefault, type Method, type MethodFamily, type MethodRegistry } from '../../../catalogue/domain/construction/method-registry';
import { METHODS } from './methods';
import { fromMillimetres, type ParameterUnit } from '../../../basics/domain/construction/parameter-units';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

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
  const traits = furnitureTraits(design);
  const chosen: Record<string, string> = {};
  for (const family of registry.families) {
    if (!family.appliesTo(traits)) continue;
    const own = savedMethod(design, family);
    const usable = own !== undefined && registry.isMethod(family.key, own) && registry.applies(registry.method(family.key, own), traits);
    const method = usable ? own : familyDefault(family, traits.key);
    if (method !== undefined) chosen[family.key] = method;
  }
  return Object.freeze(chosen);
}

/** The method the piece saved in `family`: in its own field where the family keeps one (`savedAs`), else in `methods`. */
export function savedMethod(design: MethodDesign, family: MethodFamily): string | undefined {
  const construction = design.construction;
  if (family.savedAs) return construction?.[family.savedAs];
  const saved = construction?.methods;
  return saved && Object.hasOwn(saved, family.key) ? saved[family.key] : undefined;
}

/** The piece with `method` saved as its own in `family`, its other saved choices kept: in the family's own field where it
 * keeps one (`savedAs`), else in `methods`. */
export function withMethod<Design extends MethodDesign>(design: Design, family: string, method: string, registry: MethodRegistry = METHODS): Design {
  const construction = constructionOf(design), field = registry.isFamily(family) ? registry.family(family).savedAs : undefined;
  if (field) return { ...design, construction: { ...construction, [field]: method } };
  return { ...design, construction: { ...construction, methods: { ...construction.methods, [family]: method } } };
}

/** Why the piece's method in `family` is not built, or nothing when it is: the method cannot build this piece
 * (`cannotBuild`), or it is built only with other methods of another family than the piece's (`needs`). */
export function methodRefusal(design: EditorDesign, family: string, registry: MethodRegistry = METHODS): string | undefined {
  const chosen = pieceMethods(design, registry), key = chosen[family];
  if (key === undefined) return undefined;
  const method = registry.method(family, key), own = method.cannotBuild?.(design);
  if (own) return own;
  for (const [other, keys] of Object.entries(method.needs)) {
    const theirs = chosen[other];
    if (theirs !== undefined && !keys.includes(theirs)) {
      const names = keys.map(entry => registry.method(other, entry).label).join(' or ');
      return `${method.label} is built only with ${names} (${registry.family(other).label})`;
    }
  }
  return undefined;
}

/** The method the piece is built with in each family whose part it builds now, by family key: its own, or its family's
 * default for its kind where its own is refused (`methodRefusal`). The saved choice is kept. */
export function builtMethodKeys(design: EditorDesign, registry: MethodRegistry = METHODS): Readonly<Record<string, string>> {
  const kind = furnitureTraits(design).key;
  return Object.freeze(Object.fromEntries(Object.entries(pieceMethods(design, registry))
    .filter(([family]) => familyBuilds(registry.family(family), design))
    .map(([family, key]) => [family, methodRefusal(design, family, registry) === undefined ? key : familyDefault(registry.family(family), kind)!])));
}

/** The piece as it is, then with each method of each family that applies to its kind and can build it: every way it
 * could be built. */
export function withEachMethod<Design extends MethodDesign>(design: Design, registry: MethodRegistry = METHODS): Design[] {
  if (!registry.families.length) return [design];
  const traits = furnitureTraits(design);
  return [design, ...registry.families.filter(family => family.appliesTo(traits))
    .flatMap(family => registry.methodsOf(family.key).filter(method => registry.applies(method, traits))
      .map(method => withMethod(design, family.key, method.key, registry)))];
}

/** The piece's methods in the families whose part it builds now (`MethodFamily.builds`), in family order: what its
 * hardware, its parts and its 3D model come from. */
export function builtMethods(design: EditorDesign, registry: MethodRegistry = METHODS): readonly Method[] {
  return Object.entries(builtMethodKeys(design, registry)).map(([family, key]) => registry.method(family, key));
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

/** The parameter limits the piece's methods declare, by parameter key (a later family's wins on a shared key). */
export function methodLimits(design: MethodDesign, registry: MethodRegistry = METHODS): Readonly<Record<string, ParameterLimit>> {
  const limits = Object.entries(pieceMethods(design, registry)).map(([family, key]) => registry.method(family, key).limits);
  return Object.freeze(Object.assign({}, ...limits) as Record<string, ParameterLimit>);
}

/** One limit the piece's methods put on a parameter, and what puts it: a method's label, or the name of the hardware
 * variant whose height it is. */
export interface MethodLimit { readonly limit: ParameterLimit; readonly label: string }

/** How a piece's variant of a hardware entry is found: `pieceVariant` (the installed catalog), or a profile's own items
 * while the profile is checked. */
export type VariantOf = (studioCtx: StudioContext, design: HardwareChoiceDesign, entry: HardwareEntry) => HardwareVariantSpec;

/**
 * The limits the piece's methods put on `parameter`, in family order: each method's own `limits[key]`, labelled by the
 * method, then its `hardwareLimits[key]` (B85), where the piece's variant of that hardware (`variantOf`) gives a
 * `heightMm`, in the parameter's unit and labelled by the variant's name. Like a method's own limits, a hardware limit
 * applies whether or not the piece builds the family now: a piece on legs at a 0 cm plinth still stands on its leg once
 * it has a plinth. `rangeForParameter` and the profile check narrow by each.
 */
export function methodLimitsFor(
  studioCtx: StudioContext, design: EditorDesign, parameter: { readonly key: string; readonly unit: ParameterUnit }, registry: MethodRegistry = METHODS,
  variantOf: VariantOf = pieceVariant,
): readonly MethodLimit[] {
  const { key, unit } = parameter;
  return Object.entries(pieceMethods(design, registry)).flatMap(([family, method]) => {
    const entry = registry.method(family, method), found: MethodLimit[] = [];
    if (Object.hasOwn(entry.limits, key)) found.push({ limit: entry.limits[key]!, label: entry.label });
    const hardwareKey = Object.hasOwn(entry.hardwareLimits, key) ? entry.hardwareLimits[key]! : undefined;
    const variant = hardwareKey === undefined ? undefined : variantOf(studioCtx, design, hardwareEntry(hardwareKey));
    if (variant?.heightMm) {
      const { min, max } = variant.heightMm;
      found.push({ limit: { kind: 'range', min: fromMillimetres(min, unit), max: fromMillimetres(max, unit), step: fromMillimetres(1, unit) }, label: variant.name });
    }
    // A furniture leg is sold in set heights and does not adjust.
    if (variant?.leg) found.push({ limit: { kind: 'list', values: variant.leg.heightsMm.map(mm => fromMillimetres(mm, unit)) }, label: variant.name });
    return found;
  });
}

function hardwareEntry(key: string): HardwareEntry {
  const entry = hardware(key);
  if (!entry) throw new Error(`Unknown hardware entry "${key}"`);
  return entry;
}

/** The stamp's part (D3): each family's default method for `kind`, written only where the piece would not already read
 * it, so a piece that already reads the stated method saves nothing new. */
export function stampMethods<Design extends MethodDesign>(design: Design, methods: ResolvedMethods, kind: string): Design {
  let stamped = design;
  for (const family of methods.registry.families) {
    const method = methods.defaultFor(family.key, kind);
    if (method !== undefined && pieceMethods(stamped, methods.registry)[family.key] !== method) stamped = withMethod(stamped, family.key, method, methods.registry);
  }
  return stamped;
}
