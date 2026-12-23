import type { StudioContext } from '../../catalogue/domain/studio-context';
import type { CollectionEntry } from '../../catalogue/domain/collection-registry';
import { presetDesign } from './wardrobe/default-design';
import type { ShapeTemplate } from './wardrobe/shape/shape-templates';
import type { FittingDef, FittingKind } from '../../design/domain/wardrobe/fittings';
import { KITCHEN_PRESETS, unitAppliance } from './kitchen/kitchen-design';
import { ownUnitPreset, type CabinetPreset } from './kitchen/kitchen-unit-types';
import { kitchenPresetOffered } from './kitchen/kitchen-preset-offer';
import { KITCHEN_MODULE, kitchenPresetCategory } from './kitchen/kitchen-module';
import { fittingLimitOf, offeredFittings } from './wardrobe/fitting-offer';
import { FURNITURE, type FurnitureKind, type FurnitureModule } from './furniture';
import { furnitureKind } from '../../design/domain/furniture/furniture-traits';
import { categoryAncestors, furnitureCategory, type FurnitureCategory, type ROOMS } from '../../design/domain/furniture/furniture-taxonomy';
import type { PiecePreset } from './piece-presets';
import type { FurnitureSet } from '../../spec/domain/sets/furniture-set';
import { setRefusals, type SetOffers } from '../../spec/domain/sets/set-requirements';
import type { RoomTemplate } from '../../ideas/domain/rooms/room-templates';
import { WARDROBE_MODULE } from './wardrobe/wardrobe-module';

/**
 * What a business offers for making a new piece (B24): its furniture kinds, the categories and rooms the Add sheet files
 * them under, and the wardrobe shapes, with the business's own names; and what goes in one (B23): the fittings, the
 * kitchen presets and the storage pieces. Only places that **create** a piece or a fitting read it (the Add sheet, the
 * toolbar's `new`, starter links, the first piece of a session, the welcome, Add item, a fitting's type menu, the
 * Cabinets panel, Auto design, Sketch, the design spec). Everything else works on every known kind, shape and fitting,
 * so a saved design holding what is no longer offered still opens and edits.
 */
export interface FurnitureOffer {
  /** Offered kinds, offered categories, rooms and shapes, in registry order, with the business's labels. */
  readonly kinds: readonly CollectionEntry<FurnitureModule>[];
  readonly categories: readonly CollectionEntry<FurnitureCategory>[];
  readonly rooms: readonly CollectionEntry<typeof ROOMS[number]>[];
  readonly shapes: readonly CollectionEntry<ShapeTemplate>[];
  /** The offered categories that hold an offered kind's module, a preset of an offered kind or an offered kitchen preset
   * (B80: the Laundry tile): the Add sheet's tiles. */
  readonly tiles: readonly CollectionEntry<FurnitureCategory>[];
  /** The kind a session with nothing in it starts with: the first offered. */
  readonly firstKind: FurnitureKind;
  /** The storage preset that first piece is (B81): when the business does not offer the first kind's own category (no
   * Wardrobes tile, as a business of dressings only) but offers storage pieces of that kind, the first of them in offer
   * order; else none, and the first piece is the kind's own new piece. */
  readonly firstPreset: PiecePreset | undefined;
  offersKind(kind: string): boolean;
  offersShape(id: string): boolean;
  /** Whether a storage piece preset is offered (`piece-presets`) and its kind too: one of `storagePresets`. */
  offersPreset(id: string): boolean;
  /** The storage pieces a person can add (B63): the offered `piece-presets` entries whose kind is offered, in collection
   * order (the platform's, then the business's own). */
  readonly storagePresets: readonly PiecePreset[];
  /** Offered fittings, in registry order, with the business's labels. */
  readonly fittings: readonly CollectionEntry<FittingDef>[];
  /** Whether a fitting kind is offered. Free space (`void`) has no menu and is never refused: it is not a choice. */
  offersFitting(kind: string): boolean;
  /** The offered fitting kinds when the business narrows them (fewer offered than known), else undefined: what Auto
   * design is told, so the platform's planner configuration has no new key. */
  readonly fittingLimit: readonly FittingKind[] | undefined;
  /** Kitchen presets a person can add: allowed, their unit offered, and every fitting in their parts offered; then a card
   * for each offered own unit type whose base unit and that unit's plain preset are offered (B73). */
  readonly kitchenPresets: readonly CollectionEntry<CabinetPreset>[];
  /** Whether a kitchen preset is one of `kitchenPresets` and kitchens are offered: one answer for the Cabinets panel, the
   * spec and the sets. */
  offersKitchenPreset(key: string): boolean;
  /** Whether the business offers a ready-made sketch (`sketch-templates`); which of them Sketch shows is
   * `offeredSketchTemplates` (sketch-catalog-offer.ts), which also asks for its kind, preset and fittings. */
  offersSketchTemplate(id: string): boolean;
  /** The furniture sets a person can add: offered (`furniture-sets`), and every piece in them offered (its kitchen preset,
   * storage preset or the wardrobe kind), in collection order with the business's names. */
  readonly furnitureSets: readonly CollectionEntry<FurnitureSet>[];
  offersSet(id: string): boolean;
  /** The ready-made rooms a person can open: offered (`room-templates`), their room type offered (`rooms`), and every set
   * and piece in them offered. */
  readonly roomTemplates: readonly CollectionEntry<RoomTemplate>[];
  offersRoomTemplate(id: string): boolean;
  /** The tiles shown under a room filter: every tile for `all`, else those filed in that room. */
  tilesIn(room: string): readonly CollectionEntry<FurnitureCategory>[];
  /** The label a category is shown with, offered or not: the business's name, else the registry's. */
  categoryLabel(id: string): string;
  /** Where a category sits, root first, each named through `categoryLabel`. */
  categoryPath(id: string): readonly string[];
}

/** The kind of furniture a new piece of a preset is, asked of its new design (an own preset's is its base's). */
const presetKind = (preset: PiecePreset): FurnitureKind => furnitureKind(presetDesign(preset));

const idsOf = (entries: readonly { readonly id: string }[]) => new Set<string>(entries.map(entry => entry.id));

export function furnitureOffer(studioCtx: Pick<StudioContext, 'offered' | 'all'>): FurnitureOffer {
  const kinds = studioCtx.offered('furniture-kinds'), categories = studioCtx.offered('furniture-categories');
  const rooms = studioCtx.offered('rooms'), shapes = studioCtx.offered('wardrobe-shapes');
  const kindIds = idsOf(kinds), shapeIds = idsOf(shapes);
  const offersKind = (kind: string) => kindIds.has(kind);
  const storagePresets = Object.freeze(studioCtx.offered('piece-presets').map(entry => entry.item).filter(preset => offersKind(presetKind(preset))));
  const storageIds = idsOf(storagePresets);
  const offersPreset = (id: string) => storageIds.has(id);
  // A fitting whose hardware the business offers none of is not offered either (B48): the flap without a lift fitting.
  const fittings = offeredFittings(studioCtx.offered('fittings'), collection => studioCtx.offered(collection));
  const fittingLimit = fittingLimitOf(fittings, studioCtx.all('fittings'));
  // Its own offered entries, never the static registry: a fitting the business's collection holds is offered whether or
  // not it narrows them (B47). Free space is never refused.
  const fittingIds = idsOf(fittings);
  const offersFitting = (kind: string) => kind === 'void' || fittingIds.has(kind);
  const presetIds = idsOf(studioCtx.offered('kitchen-presets')), unitIds = idsOf(studioCtx.offered('kitchen-units'));
  const choices = { presets: (key: string) => presetIds.has(key), units: (key: string) => unitIds.has(key), fittings: offersFitting, appliance: unitAppliance };
  const platformPresets = studioCtx.offered('kitchen-presets').filter(entry => kitchenPresetOffered(entry.item, choices));
  const platformPresetIds = idsOf(platformPresets);
  // A unit's plain preset is named as its unit (kitchen-design.ts): an own unit type is offered where its unit's is.
  const plainOffered = (unit: string) => KITCHEN_PRESETS.some(preset => preset.unit === unit && preset.key === unit && platformPresetIds.has(preset.key));
  const ownUnitCards = studioCtx.offered('kitchen-units').filter(entry => entry.item.id !== entry.item.unit && unitIds.has(entry.item.unit) && plainOffered(entry.item.unit))
    .map((entry): CollectionEntry<CabinetPreset> => Object.freeze({ ...entry, item: ownUnitPreset(entry.item) }));
  const kitchenPresets: readonly CollectionEntry<CabinetPreset>[] = Object.freeze([...platformPresets, ...ownUnitCards]);
  const kitchenPresetIds = idsOf(kitchenPresets), sketchIds = idsOf(studioCtx.offered('sketch-templates'));
  const held = new Set<string>([
    ...kinds.map(entry => entry.item.category),
    ...storagePresets.map(preset => preset.category),
    ...(offersKind(KITCHEN_MODULE.key) ? kitchenPresets.map(entry => kitchenPresetCategory(entry.item)) : []),
  ]);
  const tiles = Object.freeze(categories.filter(entry => held.has(entry.id)));
  // Known, not offered: a parent the business does not offer still carries its name.
  const labels = new Map(studioCtx.all('furniture-categories').map(entry => [entry.id, entry.label] as const));
  const categoryLabel = (id: string) => labels.get(id) ?? furnitureCategory(id)?.label ?? id;
  const firstModule = kinds[0]?.item ?? FURNITURE[0]!, categoryIds = idsOf(categories);
  // A set or a room is offered only where everything in it is: nothing in it is built as a fallback (B91). What each piece
  // needs is one list, read by the build too (set-requirements.ts). A kitchen preset needs kitchens offered as well.
  const offersKitchenPreset = (key: string) => offersKind(KITCHEN_MODULE.key) && kitchenPresetIds.has(key);
  const setOffers: SetOffers = { offersKind, offersKitchenPreset, offersPreset, offersShape: (id: string) => shapeIds.has(id), offersFitting };
  const furnitureSets = Object.freeze(studioCtx.offered('furniture-sets').filter(entry => !setRefusals(entry.item, setOffers).length));
  const setIds = idsOf(furnitureSets), roomIds = idsOf(rooms);
  const roomTemplates = Object.freeze(studioCtx.offered('room-templates').filter(({ item }) => roomIds.has(item.room)
    && (item.spec.sets ?? []).every(placed => setIds.has(placed.set))
    && (item.spec.kitchen ?? []).every(u => offersKitchenPreset(u.unit))
    && (item.spec.storage ?? []).every(p => offersPreset(p.piece))
    && (!item.spec.wardrobes?.length || offersKind(WARDROBE_MODULE.key))));
  const roomTemplateIds = idsOf(roomTemplates);
  const firstPreset = categoryIds.has(firstModule.category) ? undefined : storagePresets.find(preset => presetKind(preset) === firstModule.key);
  return Object.freeze({
    kinds, categories, rooms, shapes, tiles,
    firstKind: firstModule.key, firstPreset,
    offersKind,
    offersShape: setOffers.offersShape,
    offersPreset, storagePresets,
    fittings, offersFitting, fittingLimit, kitchenPresets,
    offersKitchenPreset,
    offersSketchTemplate: (id: string) => sketchIds.has(id),
    furnitureSets, offersSet: (id: string) => setIds.has(id),
    roomTemplates, offersRoomTemplate: (id: string) => roomTemplateIds.has(id),
    tilesIn: (room: string) => room === 'all' ? tiles : tiles.filter(entry => (entry.item.rooms as readonly string[]).includes(room)),
    categoryLabel,
    categoryPath: (id: string) => categoryAncestors(id).map(categoryLabel),
  });
}
