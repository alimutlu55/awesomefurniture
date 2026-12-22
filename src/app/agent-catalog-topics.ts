import type { Catalog } from '../domain/catalog/resolve-catalog';
import { studioContext, type StudioContext } from '../domain/catalog/studio-context';
import type { CollectionEntry } from '../domain/catalog/collection-registry';
import { HARDWARE_COLLECTIONS } from '../domain/hardware/hardware-collections';
import { leastHoodGap } from '../domain/kitchen/hood-over-hob';
import { createEditorState } from '../application/projects/editor-state';
import { createSpecOffer } from '../application/spec/build-from-spec';
import { starterLayouts } from '../application/projects/starter-layouts';
import { setExtent } from '../application/spec/build-spec-sets';
import { styleSays } from '../application/spec/style-step';
import { type BuiltInStudioId, createStudio, STUDIO_TEMPLATES } from '../domain/studio/studio-templates';
import type { RoomTemplate } from '../domain/rooms/room-template';
import { furnitureModule } from '../domain/furniture/furniture';
import { offeredPieceStyles } from '../domain/furniture/piece-styles';
import { frontGeometry } from '../domain/wardrobe/front-geometries';
import { madeIn, styleOverlays, type FrontStyleDef } from '../domain/wardrobe/front-styles';
import type { BoardDecorSKU } from '../domain/materials/decor-types';
import { boardChoices } from '../domain/materials/material-stocks';
import { METHODS } from '../domain/construction/methods';
import { offeredLevels } from '../domain/quality/offered-levels';
import { FIXTURES } from '../domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS } from '../domain/studio/furnishings/furnishing-kinds';
import { POSSESSIONS } from '../domain/wardrobe/possessions';
import { PURPOSES } from '../domain/wardrobe/purposes';
import { loadPaints, PAINT_BRANDS, type PaintColour } from '../domain/studio/paints/paint-catalogue';
import { WALL_FINISHES } from '../domain/studio/studio-paint';

/**
 * What the catalog tool lists, by topic: each topic reads what the business offers from its collections (`offered`) or,
 * for what is not a business's choice (paints, fixtures, furnishings, stored items), the platform's registry. One view
 * per item, in the spec's ids and centimetres; every item's picture where it has one. A new item of a collection shows
 * here with no change: the topics read collections, never lists of their own.
 */
export type CatalogItem = Readonly<Record<string, unknown>> & { readonly id: string; readonly name: string };
export interface CatalogTopic {
  readonly key: string;
  readonly title: string;
  /** The collections it lists, every one of which a business's profile states item by item (B91). */
  readonly collections: readonly string[];
  /** The filters it takes beyond search and page (`part`, `type`, `maker`, `colour`), named for the guide. */
  readonly filters?: readonly string[];
  readonly items: (studioCtx: StudioContext, catalog: Catalog) => readonly CatalogItem[];
}

/** Data a topic reads that is loaded on first use (the makers' paints), before the topics are read. */
let paints: readonly PaintColour[] = [];
export async function loadTopicData(): Promise<void> { if (!paints.length) paints = await loadPaints(); }

const pictureOf = (entry: CollectionEntry<unknown>) => entry.picture && 'image' in entry.picture ? { picture: entry.picture.image }
  : entry.picture && 'colour' in entry.picture ? { hex: entry.picture.colour } : {};
const base = (entry: CollectionEntry<unknown>) => ({ id: entry.id, name: entry.label, ...pictureOf(entry), ...(entry.layer === 'own' ? { own: true } : {}) });
/** Only platform items have a studio render. A business's own product supplies its own picture. */
const frontItem = (entry: CollectionEntry<unknown>, kind: 'door' | 'handle') => entry.layer === 'platform' && !entry.picture
  ? { ...base(entry), picture: `/assets/picker/fronts/${kind}-${encodeURIComponent(entry.id)}.webp` } : base(entry);
const offered = (studioCtx: StudioContext, key: string) => studioCtx.offered(key) as readonly CollectionEntry<any>[];
const plain = (key: string) => (studioCtx: StudioContext) => offered(studioCtx, key).map(base);

/** A piece's sizes as the editor allows them: what it starts at and the least and most of each, in cm. */
function pieceSizes(catalog: Catalog, preset: string) {
  const design = createEditorState(studioContext(catalog), preset), known = studioContext(catalog), range = furnitureModule(design).sizes(known, design);
  const axis = (a: 'w' | 'h' | 'd') => ({ usual: design[a], least: range[a][0], most: range[a][1] });
  return { width: axis('w'), height: axis('h'), depth: axis('d'), stands: furnitureModule(design).stands(design, known) };
}

/** The sizes a new piece can be in this studio: a wardrobe's, and how low its lowest storage piece is (one that stands is
 * asked as a low one: a tall one is not made low by resizing it). */
export function studioSizes(studioCtx: StudioContext) {
  const range = (preset?: string) => { const design = { ...createEditorState(studioCtx, preset), h: 0 }; return furnitureModule(design).sizes(studioCtx, design); };
  return { tall: range(), low: Math.min(...offered(studioCtx, 'piece-presets').map(e => range(e.id).h[0])) };
}

/** The ready-made rooms an agent can start from: the ones the person's gallery and its links open, furnished as they are
 * there (starter-layouts.ts), so an id names one room for both. */
export const readyRooms = (studioCtx: StudioContext) => starterLayouts(createSpecOffer(studioCtx), true);

/** A ready-made room's size from wall to wall, cm: its spec's, or that of the built-in room it stands in. */
function roomSize({ width, depth, template }: NonNullable<RoomTemplate['spec']['room']>) {
  if (width && depth || !template) return { width, depth };
  const { corners, walls } = createStudio(template as BuiltInStudioId), across = (axis: 'x' | 'z') => Math.max(...corners.map(c => c[axis])) - Math.min(...corners.map(c => c[axis])) - walls[0]!.thickness;
  return { width: across('x'), depth: across('z') };
}

const doorStyle = (studioCtx: StudioContext) => (entry: CollectionEntry<FrontStyleDef>) => {
  const style = entry.item, geometry = frontGeometry(style.geometry);
  // What this style is, from its own numbers (a profiled edge is a slab with a moulded edge, not a plain slab).
  const said = geometry?.describe(style.numbers) ?? '';
  return { ...frontItem(entry, 'door'), description: said ? said[0]!.toUpperCase() + said.slice(1) + '.' : '', made: geometry?.name ?? style.geometry,
    overlays: styleOverlays(style, offered(studioCtx, 'front-overlays').map(o => o.item)).map(o => o.key), finishTypes: style.decors };
};

/** Hinges and every hardware collection a business offers items of. */
const HARDWARE_KEYS = ['hinges', ...HARDWARE_COLLECTIONS.map(c => c.key)];

export const CATALOG_TOPICS: readonly CatalogTopic[] = [
  { key: 'finishes', title: 'Board finishes (decors) for carcass, fronts, back, drawers, worktop and backsplash', collections: ['materials'],
    filters: ['part', 'type', 'colour'],
    items: studioCtx => {
      const styles = offered(studioCtx, 'front-styles'), materials = offered(studioCtx, 'materials');
      // Each board once: a part takes the thickness it is cut in.
      const boards = new Set(boardChoices(materials.map(entry => entry.item as BoardDecorSKU)));
      return materials.filter(entry => boards.has(entry.item)).map(entry => {
        const decor = entry.item as BoardDecorSKU;
        return { ...base(entry), maker: decor.manufacturer, code: decor.code, type: decor.category, hex: decor.pbr.baseHex,
          ...(decor.pbr.textureUrl ? { picture: decor.pbr.textureUrl } : {}), parts: decor.allowedZones, thicknessMm: decor.thicknessMm,
          grain: decor.grainDirection, doorStyles: styles.filter(s => madeIn(s.item, decor)).map(s => s.id) };
      });
    } },
  { key: 'finish-types', title: 'Kinds of finish (woodgrain, plain colour, gloss…), the `type` a finish is filed under', collections: ['material-families'], items: plain('material-families') },
  { key: 'door-styles', title: 'Door styles: how doors and drawer fronts are made', collections: ['front-styles', 'front-overlays'],
    items: studioCtx => [...offered(studioCtx, 'front-styles').map(doorStyle(studioCtx)),
      ...offered(studioCtx, 'front-overlays').map(entry => ({ ...base(entry), type: 'overlay', description: 'How doors sit on the carcass (`door-overlay`).' }))] },
  { key: 'styles', title: 'Finished styles for a wardrobe or a storage piece: everything of how it looks at once (`style` step)', collections: ['piece-styles'],
    items: studioCtx => offeredPieceStyles(studioCtx).map(style => ({ id: style.key, name: style.name, ...(style.picture ? { picture: style.picture } : {}), description: `${style.note}.`, sets: styleSays(style) })) },
  { key: 'handles', title: 'Handles and the sizes each comes in (centre-to-centre mm)', collections: ['handles'],
    items: studioCtx => offered(studioCtx, 'handles').map(entry => ({ ...frontItem(entry, 'handle'), sizes: entry.item.sizes, fixing: entry.item.fixing, projectionMm: entry.item.projectionMm })) },
  { key: 'handle-colours', title: 'Handle colours', collections: ['handle-finishes'],
    items: studioCtx => offered(studioCtx, 'handle-finishes').map(entry => ({ ...base(entry), hex: entry.item.colour, sheen: entry.item.sheen })) },
  { key: 'metal-colours', title: 'Colours of the metal fittings inside a piece (rails, hinges, runners)', collections: ['accessory-finishes'],
    items: studioCtx => offered(studioCtx, 'accessory-finishes').map(entry => ({ ...base(entry), hex: entry.item.colour, sheen: entry.item.sheen })) },
  { key: 'sliding-doors', title: 'Sliding doors: how a leaf is made, the gear that carries them, how a leaf is split into panels', collections: ['sliding-leaf-builds', 'sliding-systems', 'panel-layouts'],
    items: studioCtx => [...offered(studioCtx, 'sliding-leaf-builds').map(e => ({ ...base(e), type: 'build' })),
      ...offered(studioCtx, 'sliding-systems').map(e => ({ ...base(e), type: 'gear', carriage: e.item.carriage, tracks: e.item.tracks, loadKg: e.item.loadKg })),
      ...offered(studioCtx, 'panel-layouts').map(e => ({ ...base(e), type: 'panels' }))] },
  { key: 'hardware', title: 'Hinges, runners, rails, legs and other hardware a piece is built with', collections: HARDWARE_KEYS, filters: ['type'],
    items: studioCtx => HARDWARE_KEYS.flatMap(key => offered(studioCtx, key).map(e => ({ ...base(e), type: key,
      ...(e.item.sizeLabel ? { size: e.item.sizeLabel } : {}), ...(e.item.angle ? { angle: e.item.angle } : {}), ...(e.item.loadKg ? { loadKg: e.item.loadKg } : {}),
      ...(e.item.softClose !== undefined ? { softClose: e.item.softClose } : {}) }))) },
  { key: 'fittings', title: 'What goes inside a piece: drawers, rails, shelves, baskets, appliances; and the inserts that stand in a drawer (type `insert`: `change-fitting` `insert`)',
    collections: ['fittings', 'drawer-inserts'],
    items: studioCtx => [...offered(studioCtx, 'fittings').filter(e => e.id !== 'void').map(e => ({ ...base(e), code: e.item.code, nature: e.item.nature,
      height: { usual: e.item.height, least: e.item.min, most: e.item.max }, stores: e.item.purposes ?? (e.item.purpose ? [e.item.purpose] : []) })),
      ...offered(studioCtx, 'drawer-inserts').map(e => ({ ...base(e), type: 'insert', description: e.item.holds, stores: e.item.stores }))] },
  { key: 'storage-pieces', title: 'Storage furniture that is not a wardrobe (chests, sideboards, TV units…): `storage[].piece`', collections: ['piece-presets', 'furniture-kinds'],
    filters: ['type'],
    items: (studioCtx, catalog) => [
      ...offered(studioCtx, 'furniture-kinds').map(e => ({ ...base(e), type: 'kind' })),
      ...offered(studioCtx, 'piece-presets').map(e => ({ ...base(e), type: e.item.category, description: e.item.description, holds: e.item.holds, ...pieceSizes(catalog, e.id) }))] },
  { key: 'kitchen-units', title: 'Kitchen units: `kitchen[].unit`, and the kinds of hob: `kitchen[].hob`', collections: ['kitchen-presets', 'kitchen-units', 'hob-kinds'], filters: ['type'],
    items: studioCtx => [
      ...offered(studioCtx, 'kitchen-units').map(e => ({ ...base(e), type: 'unit type', unit: e.item.unit, description: e.item.description })),
      ...offered(studioCtx, 'kitchen-presets').map(e => ({ ...base(e), type: e.item.unit, contains: (e.item.parts as readonly (readonly [string])[]).map(p => p[0]).filter(Boolean) })),
      ...offered(studioCtx, 'hob-kinds').map(e => ({ ...base(e), type: 'hob', hoodOver: leastHoodGap(studioCtx, e.item.key) }))] },
  { key: 'categories', title: 'Furniture categories and rooms, as Add furniture files them', collections: ['furniture-categories', 'rooms'],
    items: studioCtx => [...offered(studioCtx, 'furniture-categories').map(e => ({ ...base(e), type: 'category', parent: e.item.parent ?? null, rooms: e.item.rooms ?? [] })),
      ...offered(studioCtx, 'rooms').map(e => ({ ...base(e), type: 'room' }))] },
  { key: 'sets', title: 'Ready-made furniture sets (an L kitchen, a laundry wall): `sets[].set`, or the room\'s `add` action with `set`. '
      + '`floor`: the floor it takes as it starts (`width` along the wall it stands against, `depth` out from it); `rows`: how long each row is and may be (`lengths`)',
    collections: ['furniture-sets'], filters: ['type'],
    items: studioCtx => offered(studioCtx, 'furniture-sets').map(e => ({ ...base(e), type: e.item.category, description: e.item.description, rooms: e.item.rooms, shape: e.item.shape,
      ...setExtent(e.item, createSpecOffer(studioCtx)) })) },
  { key: 'rooms', title: 'Ready-made rooms, each a room with its furniture in it: start_design `{"template": id}`. `size`: the room from wall to wall. '
      + `An empty room by its shape (${STUDIO_TEMPLATES.map(t => t.id).join(', ')}) is \`template\` too`, collections: ['room-templates'], filters: ['type'],
    items: studioCtx => readyRooms(studioCtx).map(e => ({ ...base(e), type: e.item.room, layout: e.item.layout, description: e.item.description, size: roomSize(e.item.spec.room ?? {}) })) },
  { key: 'shapes', title: 'Wardrobe shapes (a sloped top, under stairs…): `wardrobes[].shape`', collections: ['wardrobe-shapes'],
    items: studioCtx => offered(studioCtx, 'wardrobe-shapes').map(e => ({ ...base(e), description: e.item.description })) },
  { key: 'sketches', title: 'Ready-made sketches a piece can start from', collections: ['sketch-templates'], filters: ['type'],
    items: studioCtx => offered(studioCtx, 'sketch-templates').map(e => ({ ...base(e), type: e.item.group })) },
  { key: 'building-methods', title: 'How a piece is built (carcass, joints, back, drawer boxes): `build-method` and `methods`', collections: [],
    items: (_known, catalog) => METHODS.families.filter(f => f.inMake).flatMap(family => studioContext(catalog).offeredMethods(family.key)
      .map(m => ({ id: m.key, name: m.label, type: family.key, family: family.label }))) },
  { key: 'quality', title: 'Quality levels: how well a piece is made, all at once (`quality`). What each would change and cost on a piece is in its actions', collections: ['quality-levels'],
    items: studioCtx => offeredLevels(studioCtx).map(({ id, label, level }) => ({ id, name: label, drawerRunners: level.runners,
      drawerBoxes: { method: level.boxes.method, board: level.boxes.board === 'boxes' ? 'a board sold for drawer boxes' : 'the carcass\'s board' },
      hinges: level.hinges === 'soft' ? 'soft closing' : 'the usual ones', edgeTapeMm: level.edgeTapeMm, back: level.back })) },
  { key: 'wall-paints', title: 'Wall paints by maker (`room.paint`: its id and colour)', collections: [], filters: ['maker', 'colour'],
    items: () => [...WALL_FINISHES.map(f => ({ id: f.id, name: f.name, type: 'finish' })),
      ...paints.map(p => ({ id: p.id, name: p.name || p.code, maker: PAINT_BRANDS.find(b => b.id === p.brand)?.name ?? p.brand, code: p.code, hex: p.hex, type: p.family }))] },
  { key: 'fixtures', title: 'Toilets, basins and other fixtures on a wall: `room.fixtures`', collections: [],
    items: () => FIXTURES.map(f => ({ id: f.key, name: f.name, description: f.description, types: f.types.map(t => ({ id: t.id, name: t.name, size: t.size })),
      setups: 'setups' in f ? (f.setups as readonly { id: string; name: string }[]).map(s => s.id) : [], finishes: f.finishes })) },
  { key: 'furnishings', title: 'Beds, rugs and other loose furniture: `room.furnishings`', collections: [],
    items: () => FURNISHINGS.map(f => ({ id: f.key, name: f.name, description: f.description, types: f.types.map(t => ({ id: t.id, name: t.name, size: t.size })), finishes: f.finishes })) },
  { key: 'stored-items', title: 'What a wardrobe is asked to hold (`roomFor`) and what a fitting stores (`purpose`)', collections: [],
    items: () => [...POSSESSIONS.map(p => ({ id: p.key, name: p.label, type: 'possession', usual: p.need.default, most: p.need.max })),
      ...PURPOSES.filter(p => !POSSESSIONS.some(x => x.key === p.key)).map(p => ({ id: p.key, name: p.label, type: 'purpose' }))] },
];
