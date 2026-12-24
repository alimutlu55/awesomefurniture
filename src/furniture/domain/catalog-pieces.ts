import type { StudioContext } from '../../catalogue/domain/studio-context';
import type { FurnitureCategory, FurnitureCategoryId } from '../../design/domain/furniture/furniture-taxonomy';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { kitchenUnit } from '../../design/domain/kitchen/kitchen-units';
import { createKitchenDesign } from './kitchen/kitchen-design';
import { isOwnUnitPreset, unitTypeOf, type CabinetPreset } from './kitchen/kitchen-unit-types';
import { KITCHEN_MODULE, kitchenPresetCategory } from './kitchen/kitchen-module';
import { kitchenUnitStart, stampNewPiece, storagePieceSize } from './catalog/stamp';
import type { FurnitureOffer } from './furniture-offer';
import type { PiecePreset } from './piece-presets';

/** What a piece of the catalogue is made from: a wardrobe shape, a storage piece or a kitchen preset. */
export type PieceStart =
  | { readonly shape: string }
  | { readonly preset: PiecePreset }
  | { readonly unit: CabinetPreset };

/** One thing Add furniture adds. */
export interface CatalogPiece {
  readonly key: string;
  /** Its photo's name (public/assets/furniture); none for a business's own, which is drawn. */
  readonly photo?: string;
  readonly name: string;
  readonly description: string;
  readonly category: string;
  /** Outer size (cm) a new one starts at; none for a wardrobe shape, which is made to any size. */
  readonly size?: { readonly w: number; readonly h: number; readonly d: number };
  /** Its carcass alone, with nothing fitted. */
  readonly empty: boolean;
  readonly start: PieceStart;
}

/** A category as the catalogue shows it: what is filed in it and in its groups, and those groups, which have groups of their
 * own the same way. */
export interface CatalogPage {
  readonly id: string;
  readonly label: string;
  /** Where it belongs; the first is the room it is made for. */
  readonly rooms: readonly string[];
  readonly pieces: readonly CatalogPiece[];
  readonly groups: readonly CatalogPage[];
  /** The piece it is shown by, and adds when a person does not look further. */
  readonly face: CatalogPiece;
  /** The category whose filled pieces a person who looks here may want instead, and what they are called here. */
  readonly filled?: FilledElsewhere;
}
interface FilledElsewhere { readonly category: string; readonly title: string }

export interface FurnitureCatalog {
  readonly pages: readonly CatalogPage[];
  /** The offered rooms that a category here is made for: what the pages can be filtered by. */
  readonly rooms: readonly { readonly id: string; readonly label: string }[];
}

/** Made for ready-made rooms and by an assistant, and not in the catalogue yet: no picture of them has been taken. */
const NOT_SHOWN: { readonly categories: readonly FurnitureCategoryId[]; readonly presets: readonly string[] } = {
  categories: ['display-cabinets', 'bookcases', 'desks', 'benches', 'cupboards', 'kids-storage', 'bathroom-cabinets'],
  presets: ['wine-cooler', 'bar-counter', 'oven-tower'],
};
/** What says most about its category, where that is not the first piece in it. */
const FACES: readonly string[] = ['kitchen-drawers', 'kitchen-laundry-tower', 'piece-dressing-double'];

/** The wardrobes are empty shapes; the ones with everything in them are the dressings. */
const FILLED: Readonly<Partial<Record<string, FilledElsewhere>>> = { wardrobe: { category: 'dressings', title: 'Ready-made wardrobes' } };

const photo = (name: string, own: boolean) => own ? {} : { photo: name };
const EMPTY = 'An empty carcass, nothing fitted';

/** Everything the business offers to add, in the order of its own lists: the wardrobe shapes, the storage pieces and the
 * kitchen presets, each category with its empty carcass (C5). */
function offeredPieces(studioCtx: StudioContext, offer: FurnitureOffer): CatalogPiece[] {
  const shapes = !offer.offersKind('wardrobe') ? [] : offer.shapes.map(({ id, label, item }): CatalogPiece => ({
    key: 'shape-' + id, photo: 'shape-' + id, name: label === item.name ? item.asPiece ?? label : label, description: item.description, category: 'wardrobe', empty: true, start: { shape: id },
  }));
  const storage = offer.storagePresets.filter(preset => !NOT_SHOWN.categories.includes(preset.category));
  const pieces = storage.map((preset): CatalogPiece => ({
    key: 'piece-' + preset.id, ...photo('piece-' + preset.id, !!preset.basedOn), name: preset.name, description: preset.description, category: preset.category, size: storagePieceSize(studioCtx, preset.id), empty: false, start: { preset },
  }));
  const carcasses = pieces.filter((piece, i) => pieces.findIndex(({ category }) => category === piece.category) === i)
    .map((piece): CatalogPiece => ({ ...piece, key: piece.key + '-empty', ...(piece.photo ? { photo: piece.photo + '-empty' } : {}), name: 'Empty carcass', description: EMPTY, empty: true }));
  return [...shapes, ...pieces, ...carcasses, ...(offer.offersKind(KITCHEN_MODULE.key) ? kitchenPieces(studioCtx, offer) : [])];
}

function kitchenPieces(studioCtx: StudioContext, offer: FurnitureOffer): CatalogPiece[] {
  const presets = offer.kitchenPresets.map(entry => entry.item).filter(preset => !NOT_SHOWN.presets.includes(preset.key));
  const piece = (preset: CabinetPreset, empty: boolean): CatalogPiece => {
    const { w, h, d } = stampNewPiece(studioCtx, createKitchenDesign(studioCtx, preset.unit, preset.key, empty), kitchenUnitStart(studioCtx, preset).own).design;
    const own = isOwnUnitPreset(preset), key = 'kitchen-' + preset.key + (empty ? '-empty' : '');
    const { name, description } = unitTypeOf(studioCtx, { unit: preset.unit, unitType: own ? preset.unitType : undefined });
    return { key, ...photo(key, own), name: empty ? 'Empty ' + name.toLowerCase() : preset.name, description: empty ? EMPTY : description,
      category: empty ? 'kitchen-empty' : kitchenPresetCategory(preset), size: { w, h, d }, empty, start: { unit: preset } };
  };
  // A plain cabinet is the preset called as its unit: a unit with an inside, that is neither a board nor let into a worktop.
  const plain = presets.filter(({ key, unit }) => key === unit && !kitchenUnit(unit).installation && !kitchenUnit(unit).fixture).map(preset => piece(preset, true));
  // A category of its own (B80: the laundry) is filled from the first of them.
  const elsewhere = new Set(presets.flatMap(preset => 'category' in preset ? [preset.category as string] : []));
  return [...presets.map(preset => piece(preset, false)), ...plain, ...plain.slice(0, 1).flatMap(first => [...elsewhere].map(category => ({ ...first, key: `${first.key}-${category}`, category })))];
}

/** The catalogue of a business: its offered categories as a tree, down to every depth, with only those that hold something.
 * A piece whose category is not offered is filed under the nearest offered one over it, and is left out where the tile
 * itself is not offered. */
export function furnitureCatalog(studioCtx: StudioContext, offer: FurnitureOffer): FurnitureCatalog {
  const pieces = offeredPieces(studioCtx, offer), known = new Map<string, FurnitureCategory>(studioCtx.all('furniture-categories').map(entry => [entry.id, entry.item]));
  const offered = new Set(offer.categories.map(entry => entry.id)), isTile = (id: string) => (known.get(id)?.rooms.length ?? 0) > 0;
  const nearest = (id: string | null | undefined): string | null => !id || offered.has(id) ? id ?? null : isTile(id) ? null : nearest(known.get(id)?.parent);
  const page = (id: string, label: string): CatalogPage[] => {
    const groups = offer.categories.filter(entry => entry.id !== id && !isTile(entry.id) && nearest(entry.item.parent) === id).flatMap(entry => page(entry.id, entry.label));
    const inside = [...pieces.filter(piece => nearest(piece.category) === id), ...groups.flatMap(group => group.pieces)], [first] = inside;
    return first ? [{ id, label, rooms: known.get(id)?.rooms ?? [], pieces: inside, groups, face: inside.find(piece => FACES.includes(piece.key)) ?? first, ...(FILLED[id] ? { filled: FILLED[id] } : {}) }] : [];
  };
  const pages = offer.categories.filter(entry => isTile(entry.id)).flatMap(entry => page(entry.id, entry.label));
  return { pages, rooms: offer.rooms.filter(room => pages.some(({ rooms }) => rooms[0] === room.id)).map(({ id, label }) => ({ id, label })) };
}

/** What a piece in the room is told by: what it was made from, and what stands in it. */
export type StandingPiece = Pick<EditorDesign, 'piecePreset' | 'unit' | 'unitType' | 'shape' | 'secs'>;
/** The piece of the catalogue that one in the room looks like most: made from the same thing, and of a kitchen's units, which
 * keep no name, the one whose fittings it has. Undefined: the business no longer offers anything like it. */
export function catalogPieceLike({ pages }: FurnitureCatalog, piece: StandingPiece): CatalogPiece | undefined {
  const inside = [...new Set(piece.secs.flat().map(item => item.k))].sort().join(), pieces = pages.flatMap(page => page.pieces);
  if (piece.unit !== undefined) {
    const units = pieces.flatMap(entry => 'unit' in entry.start && entry.start.unit.unit === piece.unit ? [{ entry, unit: entry.start.unit }] : []);
    const held = (unit: CabinetPreset) => [...new Set(unit.parts.map(([kind]) => kind as string))].sort().join();
    return (units.find(({ unit }) => isOwnUnitPreset(unit) && unit.unitType === piece.unitType) ?? units.find(({ unit, entry }) => held(unit) === inside && entry.empty === !inside)
      ?? units.find(({ entry }) => entry.empty === !inside) ?? units[0])?.entry;
  }
  const made = piece.piecePreset === undefined ? pieces.filter(({ start }) => 'shape' in start && start.shape === (piece.shape?.template ?? 'regular'))
    : pieces.filter(({ start }) => 'preset' in start && start.preset.id === piece.piecePreset);
  return made.find(({ empty }) => empty === !inside) ?? made[0];
}
