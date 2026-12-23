import type { FieldProblem } from '../../catalogue/domain/construction/field-descriptors';
import type { FurnitureModule } from '../../furniture/domain/furniture';
import { furnitureTraits } from '../../design/domain/furniture/furniture-traits';
import { SIZE_AXES, SIZE_KINDS, sizeKindOf, storageKindOf, type SizeAxis, type SizeKind } from '../../furniture/domain/size-kinds';
import { basePresetOf, type PiecePreset } from '../../furniture/domain/piece-presets';
import { presetLayoutProblems } from '../../furniture/domain/preset-layout';
import { sizeLimitKeys } from '../../furniture/domain/size-limit-parameters';
import { startingSizeKeyOf } from '../../furniture/domain/starting-size-parameters';
import { createKitchenDesign, kitchenPreset, unitAppliance, type KitchenPreset } from '../../furniture/domain/kitchen/kitchen-design';
import { KITCHEN_MODULE } from '../../furniture/domain/kitchen/kitchen-module';
import { STARTING_KITCHEN_SLOT } from '../../furniture/domain/kitchen/kitchen-collections';
import { kitchenPresetOffered } from '../../furniture/domain/kitchen/kitchen-preset-offer';
import { kitchenUnit } from '../../design/domain/kitchen/kitchen-units';
import type { KitchenUnitType } from '../../furniture/domain/kitchen/kitchen-unit-types';
import type { ProfileRegistries } from './profile-sections';
import type { ResolvedCollections } from './collections-section';
import type { ResolvedParameter, ResolvedParameters } from './parameters-section';
import { presetStartingSize, presetStorageStartingSize, presetStorageStartingValues } from '../../furniture/domain/catalog/starting-values';
import { applyDefaults, type StampCatalog } from '../../furniture/domain/catalog/stamp-defaults';
import { stampMethods, type ResolvedMethods } from './construction/methods-section';
import { pieceMethods, type VariantOf } from '../../furniture/domain/construction/piece-methods';
import { HARDWARE_PIECES_SLOT, hardwareCollectionKey } from '../../catalogue/domain/hardware/hardware-collections';
import { hardware } from '../../catalogue/domain/hardware/hardware-registry';
import type { HardwareVariantSpec } from '../../catalogue/domain/hardware/hardware-types';
import { pieceVariant, withHardwareVariant } from '../../catalogue/domain/hardware/piece-variants';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { methodLimitBreach } from '../../furniture/domain/construction/parameter-limits';
import { defaultMaterials } from '../../catalogue/domain/materials/configured-materials';
import { presetDesign } from '../../furniture/domain/wardrobe/default-design';
import { fittingLimitOf, fittingOffered, offeredFittings } from '../../furniture/domain/wardrobe/fitting-offer';
import { FITTINGS } from '../../design/domain/wardrobe/fittings';
import { toMillimetres } from '../../basics/domain/construction/parameter-units';
import { BOARD_STOCK_ZONES } from '../../design/domain/make/make-construction';
import type { BoardDecorSKU } from '../../catalogue/domain/materials/decor-types';
import type { SlidingSystem } from '../../furniture/domain/wardrobe/sliding-doors';
import { newDesignOf, newDesignsOf } from '../../furniture/domain/catalog/new-designs';

import type { KnownItems } from '../../catalogue/domain/known-items';
import { resolvingContext } from '../../catalogue/domain/resolving-context';
/**
 * Checks across sections, run by `resolveCatalog` once every section has resolved: what one section offers must agree
 * with what another sets. Each returns the profile's problems, with paths from the profile's root. A new one is one entry
 * in `CATALOG_CHECKS`.
 */

/** What a catalog-wide check reads: the resolved sections it needs, when the profile has them. */
export interface CatalogSections {
  readonly parameters?: ResolvedParameters;
  readonly collections?: ResolvedCollections;
  readonly methods?: ResolvedMethods;
}
export type CatalogCheck = (catalog: CatalogSections, registries: Required<ProfileRegistries>, known: KnownItems) => FieldProblem[];

const AXIS_WORDS = { w: ['wide', 'widths'], h: ['high', 'heights'], d: ['deep', 'depths'] } as const satisfies Record<SizeAxis, readonly [string, string]>;

/** The resolved parameters a registry knows; one it does not know (a test's own registry) has no business default. */
function knownParameters(parameters: ResolvedParameters, registries: Required<ProfileRegistries>): ResolvedParameters {
  const keys = new Set(registries.parameters.map(parameter => parameter.key));
  const unset = (key: string) => ({ defaultFor: () => undefined }) as unknown as ResolvedParameter<typeof key>;
  return { get: key => keys.has(key) ? parameters.get(key) : unset(key), list: parameters.list.filter(p => keys.has(p.key)) } as ResolvedParameters;
}

/** A size kind's business limits on one axis for a kind of furniture (mm, each side when set) and the words that name them. */
function limitsOf(parameters: ResolvedParameters, kind: SizeKind, axis: SizeAxis, furniture: string) {
  const keys = sizeLimitKeys(kind.key)[axis];
  const min = parameters.get(keys.min).defaultFor(furniture), max = parameters.get(keys.max).defaultFor(furniture);
  const [low, high] = kind.platform[axis];
  /** The limit `mm` lies outside, or none. */
  const outside = (mm: number) => min !== undefined && mm < min ? keys.min : max !== undefined && mm > max ? keys.max : undefined;
  return { outside, range: `${(min ?? low * 10) / 10}–${(max ?? high * 10) / 10}` };
}

/** The new piece a size kind starts as, and the furniture kind its business defaults are kept under. */
function newPieceOf(kind: SizeKind, registries: Required<ProfileRegistries>, known: KnownItems) {
  for (const module of registries.kinds) {
    const piece = newDesignsOf(module, known).find(design => sizeKindOf(resolvingContext(known), design)?.key === kind.key);
    if (piece) return { piece, furniture: furnitureTraits(piece).key };
  }
  return undefined;
}

/** Every size kind's starting size (the business's default, else today's new piece) lies inside the business's own size
 * limits for its kind of furniture (B51), on every axis: otherwise a new one would not fit its own limits. */
export const startingSizesFitSizeLimits: CatalogCheck = ({ parameters }, registries, known: KnownItems) => {
  if (!parameters) return [];
  const params = knownParameters(parameters, registries);
  return SIZE_KINDS.flatMap(kind => {
    const start = newPieceOf(kind, registries, known);
    if (!start) return [];
    const { piece, furniture } = start;
    return SIZE_AXES.flatMap(axis => {
      const key = startingSizeKeyOf(kind.key, axis), chosen = params.get(key).defaultFor(furniture);
      const mm = chosen ?? Math.round(piece[axis] * 10), { outside, range } = limitsOf(params, kind, axis, furniture);
      const limit = outside(mm);
      if (!limit) return [];
      const [word, plural] = AXIS_WORDS[axis], within = `${kind.name} ${plural} ${range} cm`;
      return [chosen !== undefined ? {
        path: `parameters.${key}.defaults.${furniture}`,
        message: `${mm / 10} cm is outside ${within} (parameters.${limit}): a new one would not fit its own limits`,
      } : {
        path: `parameters.${limit}.defaults.${furniture}`,
        message: `a new ${kind.name} starts ${mm / 10} cm ${word}, outside ${within}: set parameters.${key} inside it or widen the limit`,
      }];
    });
  });
};

/** Every offered kitchen preset whose unit has a size kind lies inside that kind's business limits for kitchens (B15),
 * at the size a new one starts at (`presetStartingSize`). Reported only on an axis where that differs from its unit's
 * starting size (its own size, a business preset size, or an appliance that kept its width): the unit's own start is
 * reported once, by `startingSizesFitSizeLimits`. Otherwise the stamp would skip the limit a new one does not fit, and
 * the preset would silently keep the platform's limits. */
export const offeredPresetsFitSizeLimits: CatalogCheck = ({ parameters, collections }, registries, known: KnownItems) => {
  if (!parameters || !collections || !registries.collections.some(collection => collection.key === 'kitchen-presets')) return [];
  const params = knownParameters(parameters, registries);
  const offered = collections.get('kitchen-presets').offered.map(entry => entry.item as KitchenPreset);
  return offered.flatMap(preset => {
    const unit = kitchenUnit(preset.unit), kind = SIZE_KINDS.find(kind => kind.unit === unit.key);
    if (!kind) return [];
    const furniture = furnitureTraits(createKitchenDesign(resolvingContext(known), preset.unit)).key, size = presetStartingSize(preset, params, known);
    return SIZE_AXES.flatMap(axis => {
      const unitStart = params.get(startingSizeKeyOf(kind.key, axis)).defaultFor(furniture) ?? Math.round(unit[axis] * 10);
      const mm = Math.round(size[axis] * 10);
      if (mm === unitStart) return [];
      const { outside, range } = limitsOf(params, kind, axis, furniture), key = outside(mm);
      if (!key) return [];
      const [word, plural] = AXIS_WORDS[axis];
      return [{
        path: 'collections.kitchen-presets',
        message: `offers ${preset.name} at ${size[axis]} cm ${word}, outside ${kind.name} ${plural} ${range} cm (parameters.${key}): leave it out or widen the limit`,
      }];
    });
  });
};

/** Every offered own storage preset (B63) lies inside its base's size kind's business limits, at the size a new one starts
 * at (`presetStorageStartingSize`). Reported only on an axis where that differs from its base kind's starting size (the
 * business gave the preset its own): the kind's own start is reported once, by `startingSizesFitSizeLimits`. Otherwise the
 * stamp would skip the limit a new one does not fit. */
export const offeredStoragePresetsFitSizeLimits: CatalogCheck = ({ parameters, collections }, registries, known: KnownItems) => {
  if (!parameters || !collections || !registries.collections.some(collection => collection.key === 'piece-presets')) return [];
  const params = knownParameters(parameters, registries);
  const offered = collections.get('piece-presets').offered.map(entry => entry.item as PiecePreset).filter(preset => preset.basedOn);
  return offered.flatMap(preset => {
    const kind = storageKindOf(basePresetOf(preset));
    return kind ? ownSizeProblems(preset.name, kind, presetStorageStartingSize(preset, params), 'collections.piece-presets', params, registries, known) : [];
  });
};

/** A business's own item (B63, B73) at its own `size` (cm, on the axes it sets) lies inside its `kind`'s business limits.
 * Reported only on an axis where that differs from the kind's starting size: the kind's own start is reported once, by
 * `startingSizesFitSizeLimits`. Otherwise the stamp would skip the limit a new one does not fit. */
function ownSizeProblems(name: string, kind: SizeKind, size: Partial<Record<SizeAxis, number>>, path: string,
  params: ResolvedParameters, registries: Required<ProfileRegistries>, known: KnownItems): FieldProblem[] {
  const start = newPieceOf(kind, registries, known);
  if (!start) return [];
  return SIZE_AXES.flatMap(axis => {
    const cm = size[axis];
    if (cm === undefined) return [];
    const kindStart = params.get(startingSizeKeyOf(kind.key, axis)).defaultFor(start.furniture) ?? Math.round(start.piece[axis] * 10);
    const mm = Math.round(cm * 10);
    if (mm === kindStart) return [];
    const { outside, range } = limitsOf(params, kind, axis, start.furniture), key = outside(mm);
    if (!key) return [];
    const [word, plural] = AXIS_WORDS[axis];
    return [{ path, message: `offers ${name} at ${cm} cm ${word}, outside ${kind.name} ${plural} ${range} cm (parameters.${key}): leave it out or widen the limit` }];
  });
}

/** Every offered own kitchen unit type (B73) lies inside its base unit's size kind's business limits, at its own size.
 * Reported only on an axis it sets to other than its base unit's starting size: that start is reported once, by
 * `startingSizesFitSizeLimits`. Otherwise the stamp would skip the limit a new one does not fit. */
export const offeredUnitTypesFitSizeLimits: CatalogCheck = ({ parameters, collections }, registries, known: KnownItems) => {
  if (!parameters || !collections || !registries.collections.some(collection => collection.key === 'kitchen-units')) return [];
  const params = knownParameters(parameters, registries);
  const offered = collections.get('kitchen-units').offered.map(entry => entry.item as KitchenUnitType).filter(type => type.id !== type.unit);
  return offered.flatMap(type => {
    const kind = SIZE_KINDS.find(kind => kind.unit === type.unit);
    return kind ? ownSizeProblems(type.name, kind, type.ownSize ?? {}, 'collections.kitchen-units', params, registries, known) : [];
  });
};

/** Every offered own storage preset (B63) is filed under a category the business offers: the Add sheet shows a piece only
 * under its category's tile, so one filed elsewhere could never be added. */
export const ownStoragePresetsAreFiled: CatalogCheck = ({ collections }, registries) => {
  const registered = (key: string) => registries.collections.some(collection => collection.key === key);
  if (!collections || !registered('piece-presets') || !registered('furniture-categories')) return [];
  const categories = collections.get('furniture-categories');
  return collections.get('piece-presets').offered.map(entry => entry.item as PiecePreset)
    .filter(preset => preset.basedOn && !categories.isOffered(preset.category))
    .map(preset => ({
      path: 'collections.piece-presets',
      message: `${preset.name} is filed under ${categories.get(preset.category)?.label ?? preset.category}, which is not offered: offer it or choose another`,
    }));
};

/** Every offered own storage preset (B74) opens with what the business offers: the fittings of its layout, its front
 * style and its handle. Its layout is checked on a new one as the business makes it: stamped as `createEditorState`
 * stamps it (its starting size, board thicknesses, plinth), with the fittings the business offers, so a layout the
 * checks let through always applies. A retired preset is not checked: no new one is made. Reported at the own item's
 * field (`layout.<step>` for a space). */
export const ownStoragePresetsOpenWithOffered: CatalogCheck = ({ parameters, collections, methods }, registries, known: KnownItems) => {
  const registered = (key: string) => registries.collections.some(collection => collection.key === key);
  if (!collections || !registered('piece-presets')) return [];
  const presets = collections.get('piece-presets');
  const offersFitting = fittingOfferIn(collections, registered);
  // A glass front in a layout takes its decor from the materials the business offers (B78).
  const offeredMaterials = registered('materials') ? collections.get('materials').offered.map(entry => entry.item as BoardDecorSKU) : [];
  const params = parameters && knownParameters(parameters, registries);
  // A new one as createEditorState makes it: the preset's design with the default materials, stamped at its start. It is
  // stamped as its base preset (the same size kind and fittings): nothing is installed yet, so the stamp could not find
  // the own preset's size kind by its id (sizeKindOf reads the installed items), and its own starting size is given here.
  const newPiece = (preset: PiecePreset, known: KnownItems) => {
    const design = presetDesign(preset);
    if (!params) return design;
    const stamped = applyDefaults({ ...design, piecePreset: basePresetOf(preset), materials: defaultMaterials() },
      { parameters: params, collections, methods } as StampCatalog, presetStorageStartingValues(preset, params), known).design;
    return { ...stamped, piecePreset: preset.id };
  };
  const fields = [['frontStyle', 'front-styles'], ['handle', 'handles']] as const;
  return presets.known.filter(entry => entry.layer === 'own').flatMap((entry, index) => {
    const preset = entry.item as PiecePreset, at = `collections.piece-presets.own[${index}]`;
    if (!presets.isOffered(entry.id)) return [];
    const fronts = fields.flatMap(([field, key]) => {
      const id = preset[field];
      return id === undefined || !registered(key) || collections.get(key).isOffered(id) ? []
        : [{ path: `${at}.${field}`, message: `"${id}" is not offered by ${key}: offer it or choose another` }];
    });
    const layout = preset.layout ? presetLayoutProblems(resolvingContext(known), preset, offersFitting, offeredMaterials, newPiece(preset, known)) : [];
    return [...layout.map(p => ({ path: `${at}.${p.path}`, message: p.message })), ...fronts];
  });
};

/** Whether the business offers a fitting kind, as `furnitureOffer` answers it: its offered fittings whose hardware it
 * offers (`offeredFittings`, B48). A collection the registries do not hold (a test's own) narrows nothing. */
function fittingOfferIn(collections: ResolvedCollections, registered: (key: string) => boolean): (kind: string) => boolean {
  const offered = (key: string) => registered(key) ? collections.get(key).offered : undefined;
  const entries = (registered('fittings') ? collections.get('fittings').offered : FITTINGS.map(item => ({ item }))) as readonly { item: { key: string } }[];
  const fittingsKnown = registered('fittings') ? collections.get('fittings').known : FITTINGS;
  const limit = fittingLimitOf(offeredFittings(entries, offered), fittingsKnown);
  return kind => fittingOffered(limit, kind);
}

/** A business offers some furniture; every shaped kind it offers (wardrobes) starts from a shape it offers (B24): a new
 * one is made at the shape its kind's new piece has (no shape: regular), by the Add sheet's plain card, the first piece
 * of a session and the welcome alike; and the kind a kitchen starts as offers the preset it starts from (B23), with its
 * unit and its fittings (`kitchenPresetOffered`). Otherwise the business could make nothing, or make what it does not
 * offer. */
export const offeredFurnitureCanStart: CatalogCheck = ({ collections }, registries, known: KnownItems) => {
  const registered = (key: string) => registries.collections.some(collection => collection.key === key);
  if (!collections || !registered('furniture-kinds')) return [];
  const kinds = collections.get('furniture-kinds').offered.map(entry => entry.item as FurnitureModule);
  if (kinds.length === 0) return [{ path: 'collections.furniture-kinds.allow', message: 'offers no kind of furniture: offer at least one' }];
  return [...shapesCanStart(kinds, collections, registered, known), ...kitchenCanStart(kinds, collections, registered)];
};

function shapesCanStart(kinds: readonly FurnitureModule[], collections: ResolvedCollections, registered: (key: string) => boolean, known: KnownItems): FieldProblem[] {
  if (!registered('wardrobe-shapes')) return [];
  const shapes = collections.get('wardrobe-shapes');
  return kinds.filter(module => module.shaped).flatMap(module => {
    const start = newDesignOf(module, known).shape?.template ?? 'regular';
    return shapes.isOffered(start) ? [] : [{
      path: 'collections.wardrobe-shapes',
      message: `offers ${module.noun}s but not the ${start} shape: a plain ${module.noun}, the first piece of a session and the welcome start ${start}; offer it`,
    }];
  });
}

function kitchenCanStart(kinds: readonly FurnitureModule[], collections: ResolvedCollections, registered: (key: string) => boolean): FieldProblem[] {
  if (!registered('kitchen-presets')) return [];
  // The business's starting preset (B91); a registry without the slot's kind starts no kitchen.
  const module = KITCHEN_MODULE, start = collections.get('kitchen-presets').defaultFor(STARTING_KITCHEN_SLOT, module.key);
  const preset = start === undefined ? undefined : kitchenPreset(start);
  if (!kinds.includes(module) || !preset) return [];
  /** Offered in a registered collection; one the registries do not hold (a test's own) narrows nothing. */
  const offers = (key: string) => (id: string) => !registered(key) || collections.get(key).isOffered(id);
  const choices = { presets: offers('kitchen-presets'), units: offers('kitchen-units'), fittings: fittingOfferIn(collections, registered), appliance: unitAppliance };
  return kitchenPresetOffered(preset, choices) ? [] : [{
    path: 'collections.kitchen-presets',
    message: `offers kitchen ${module.noun}s but not the ${preset.name} preset: a kitchen starts from it; offer it, its unit and its fittings`,
  }];
}

/** A business that offers sliding systems can start a piece sliding (B83, `slidingStart`): it offers a two-track system
 * and a leaf build. One that offers no system offers no sliding doors, and passes. */
export const offeredSlidingCanStart: CatalogCheck = ({ collections }, registries) => {
  const registered = (key: string) => registries.collections.some(collection => collection.key === key);
  if (!collections || !registered('sliding-systems') || !registered('sliding-leaf-builds')) return [];
  const systems = collections.get('sliding-systems').offered.map(entry => entry.item as SlidingSystem);
  if (!systems.length) return [];
  return [
    ...(systems.some(system => system.tracks === 2) ? [] : [{ path: 'collections.sliding-systems', message: 'Offer a 2-track sliding system: a piece starts sliding on two tracks.' }]),
    ...(collections.get('sliding-leaf-builds').offered.length ? [] : [{ path: 'collections.sliding-leaf-builds', message: 'Offer a sliding leaf build.' }]),
  ];
};

/** D4 (B69): a listed value of a stock-backed thickness (a parameter with `stock`) is a stock some offered material comes
 * in for that role's zone, or a client could pick a thickness no board is cut in. A range is not checked: its stock is
 * chosen when it is read. */
export const listedStocksAreOffered: CatalogCheck = ({ parameters, collections }, registries) => {
  if (!parameters || !collections) return [];
  // Asked only when a stock is listed: a test's own registries may hold no materials.
  let offered: readonly Pick<BoardDecorSKU, 'thicknessMm' | 'allowedZones'>[] | undefined;
  return registries.parameters.flatMap(({ key, stock, unit }) => {
    const limit = stock ? parameters.get(key).limit : undefined;
    if (!stock || limit?.kind !== 'list') return [];
    offered ??= collections.get('materials').offered.map(entry => entry.item as Pick<BoardDecorSKU, 'thicknessMm' | 'allowedZones'>);
    const zone = BOARD_STOCK_ZONES[stock];
    return limit.values.flatMap((value, i) => {
      const mm = toMillimetres(value, unit);
      return offered!.some(item => item.thicknessMm === mm && item.allowedZones.includes(zone)) ? []
        : [{ path: `parameters.${key}.values[${i}]`, message: `${mm} mm is not a stock any offered material comes in for ${zone}` }];
    });
  });
};

/** B28: a business's parameter default for a kind is one the kind's new piece can be built with on the business's own
 * default methods (`stampMethods`): inside every method limit on it, or the parameter's `off` (no plinth). A wardrobe
 * default of 3 cm is refused on a plinth frame and taken on legs. B85: the piece also takes the business's default
 * variant of each hardware its methods fit, looked up in the profile's own collections (never the installed catalog), so
 * an own leg's height range limits the default too ("16 cm cannot be built on Sockel 120"). */
export const parameterDefaultsBuildOnMethods: CatalogCheck = ({ parameters, collections, methods }, registries, known: KnownItems) => {
  if (!parameters) return [];
  const params = knownParameters(parameters, registries);
  const variantOf = profileVariantOf(collections);
  return registries.kinds.flatMap(module => {
    const stamped = methods ? stampMethods(newDesignOf(module, known), methods, module.key) : newDesignOf(module, known);
    const piece = withDefaultHardware(stamped, collections, module.key, registries, known);
    return params.list.flatMap(({ key, parameter }) => {
      const value = params.get(key).defaultFor(module.key);
      if (value === undefined || !parameter.appliesTo(piece, resolvingContext(known))) return [];
      const breach = methodLimitBreach(resolvingContext(known), piece, parameter, value, registries.methods, variantOf);
      return breach ? [{ path: `parameters.${key}.defaults.${module.key}`, message: breach.text }] : [];
    });
  });
};

/** The piece with the business's default variant of each hardware its methods fit, as the stamp writes it (the collection's
 * `pieces` slot), and nothing else of the stamp. */
function withDefaultHardware(piece: EditorDesign, collections: ResolvedCollections | undefined, kind: string, registries: Required<ProfileRegistries>, known: KnownItems): EditorDesign {
  if (!collections) return piece;
  const fitted = Object.entries(pieceMethods(piece, registries.methods)).flatMap(([family, method]) => registries.methods.method(family, method).hardware);
  return [...new Set(fitted)].reduce((design, key) => {
    const entry = hardware(key), collection = entry && hardwareCollectionKey(entry);
    // A test's own registries may hold no such collection.
    const id = collection !== undefined && collections.keys.includes(collection) ? collections.get(collection).defaultFor(HARDWARE_PIECES_SLOT, kind) : undefined;
    return id === undefined ? design : withHardwareVariant(resolvingContext(known), design, key, id);
  }, piece);
}

/** A piece's variant of a hardware entry, from the profile being checked: its collection's item, else `pieceVariant`. */
function profileVariantOf(collections: ResolvedCollections | undefined): VariantOf {
  return (studioCtx, design, entry) => {
    const collection = hardwareCollectionKey(entry), id = design.construction?.hardware?.[entry.key];
    const item = collections && collection !== undefined && id !== undefined && collections.keys.includes(collection)
      ? collections.get(collection).get(id)?.item : undefined;
    return (item as HardwareVariantSpec | undefined) ?? pieceVariant(studioCtx, design, entry);
  };
}

/** Every catalog-wide check, in the order its problems are reported. */
export const CATALOG_CHECKS: readonly CatalogCheck[] = [
  startingSizesFitSizeLimits, offeredPresetsFitSizeLimits, offeredStoragePresetsFitSizeLimits, offeredUnitTypesFitSizeLimits,
  ownStoragePresetsAreFiled, ownStoragePresetsOpenWithOffered, offeredFurnitureCanStart, listedStocksAreOffered,
  offeredSlidingCanStart, parameterDefaultsBuildOnMethods,
];
