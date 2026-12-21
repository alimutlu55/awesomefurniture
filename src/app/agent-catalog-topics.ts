import type { Catalog } from '../domain/catalog/resolve-catalog';
import { catalogPort } from '../domain/catalog/catalog-port';
import { knownItems, type KnownItems } from '../domain/catalog/known-items';
import type { CollectionEntry } from '../domain/catalog/collection-registry';
import { HARDWARE_COLLECTIONS } from '../domain/hardware/hardware-collections';
import { createEditorState } from '../application/projects/editor-state';
import { furnitureModule } from '../domain/furniture/furniture';
import { frontGeometry } from '../domain/wardrobe/front-geometries';
import { madeIn, styleOverlays, type FrontStyleDef } from '../domain/wardrobe/front-styles';
import type { BoardDecorSKU } from '../domain/materials/decor-types';
import { METHODS } from '../domain/construction/methods';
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
  readonly items: (known: KnownItems, catalog: Catalog) => readonly CatalogItem[];
}

/** Data a topic reads that is loaded on first use (the makers' paints), before the topics are read. */
let paints: readonly PaintColour[] = [];
export async function loadTopicData(): Promise<void> { if (!paints.length) paints = await loadPaints(); }

const pictureOf = (entry: CollectionEntry<unknown>) => entry.picture && 'image' in entry.picture ? { picture: entry.picture.image }
  : entry.picture && 'colour' in entry.picture ? { hex: entry.picture.colour } : {};
const base = (entry: CollectionEntry<unknown>) => ({ id: entry.id, name: entry.label, ...pictureOf(entry), ...(entry.layer === 'own' ? { own: true } : {}) });
const offered = (known: KnownItems, key: string) => known.offered(key) as readonly CollectionEntry<any>[];
const plain = (key: string) => (known: KnownItems) => offered(known, key).map(base);

/** A piece's sizes as the editor allows them: what it starts at and the least and most of each, in cm. */
function pieceSizes(catalog: Catalog, preset: string) {
  const design = createEditorState(catalogPort(catalog), preset), known = knownItems(catalog), range = furnitureModule(design).sizes(design, known);
  const axis = (a: 'w' | 'h' | 'd') => ({ usual: design[a], least: range[a][0], most: range[a][1] });
  return { width: axis('w'), height: axis('h'), depth: axis('d'), stands: furnitureModule(design).stands(design, known) };
}

const doorStyle = (known: KnownItems) => (entry: CollectionEntry<FrontStyleDef>) => {
  const style = entry.item, geometry = frontGeometry(style.geometry);
  return { ...base(entry), description: geometry?.description ?? '', made: geometry?.name ?? style.geometry,
    overlays: styleOverlays(style, offered(known, 'front-overlays').map(o => o.item)).map(o => o.key), finishTypes: style.decors };
};

/** Hinges and every hardware collection a business offers items of. */
const HARDWARE_KEYS = ['hinges', ...HARDWARE_COLLECTIONS.map(c => c.key)];

export const CATALOG_TOPICS: readonly CatalogTopic[] = [
  { key: 'finishes', title: 'Board finishes (decors) for carcass, fronts, back, drawers, worktop and backsplash', collections: ['materials'],
    filters: ['part', 'type', 'colour'],
    items: known => {
      const styles = offered(known, 'front-styles');
      return offered(known, 'materials').map(entry => {
        const decor = entry.item as BoardDecorSKU;
        return { ...base(entry), maker: decor.manufacturer, code: decor.code, type: decor.category, hex: decor.pbr.baseHex,
          ...(decor.pbr.textureUrl ? { picture: decor.pbr.textureUrl } : {}), parts: decor.allowedZones, thicknessMm: decor.thicknessMm,
          grain: decor.grainDirection, doorStyles: styles.filter(s => madeIn(s.item, decor)).map(s => s.id) };
      });
    } },
  { key: 'finish-types', title: 'Kinds of finish (woodgrain, plain colour, gloss…), the `type` a finish is filed under', collections: ['material-families'], items: plain('material-families') },
  { key: 'door-styles', title: 'Door styles: how doors and drawer fronts are made', collections: ['front-styles', 'front-overlays'],
    items: known => [...offered(known, 'front-styles').map(doorStyle(known)),
      ...offered(known, 'front-overlays').map(entry => ({ ...base(entry), type: 'overlay', description: 'How doors sit on the carcass (`door-overlay`).' }))] },
  { key: 'handles', title: 'Handles and the sizes each comes in (centre-to-centre mm)', collections: ['handles'],
    items: known => offered(known, 'handles').map(entry => ({ ...base(entry), sizes: entry.item.sizes, fixing: entry.item.fixing, projectionMm: entry.item.projectionMm })) },
  { key: 'handle-colours', title: 'Handle colours', collections: ['handle-finishes'],
    items: known => offered(known, 'handle-finishes').map(entry => ({ ...base(entry), hex: entry.item.colour, sheen: entry.item.sheen })) },
  { key: 'metal-colours', title: 'Colours of the metal fittings inside a piece (rails, hinges, runners)', collections: ['accessory-finishes'],
    items: known => offered(known, 'accessory-finishes').map(entry => ({ ...base(entry), hex: entry.item.colour, sheen: entry.item.sheen })) },
  { key: 'sliding-doors', title: 'Sliding doors: how a leaf is made, the gear that carries them, how a leaf is split into panels', collections: ['sliding-leaf-builds', 'sliding-systems', 'panel-layouts'],
    items: known => [...offered(known, 'sliding-leaf-builds').map(e => ({ ...base(e), type: 'build' })),
      ...offered(known, 'sliding-systems').map(e => ({ ...base(e), type: 'gear', carriage: e.item.carriage, tracks: e.item.tracks, loadKg: e.item.loadKg })),
      ...offered(known, 'panel-layouts').map(e => ({ ...base(e), type: 'panels' }))] },
  { key: 'hardware', title: 'Hinges, runners, rails, legs and other hardware a piece is built with', collections: HARDWARE_KEYS, filters: ['type'],
    items: known => HARDWARE_KEYS.flatMap(key => offered(known, key).map(e => ({ ...base(e), type: key,
      ...(e.item.sizeLabel ? { size: e.item.sizeLabel } : {}), ...(e.item.angle ? { angle: e.item.angle } : {}), ...(e.item.loadKg ? { loadKg: e.item.loadKg } : {}),
      ...(e.item.softClose !== undefined ? { softClose: e.item.softClose } : {}) }))) },
  { key: 'fittings', title: 'What goes inside a piece: drawers, rails, shelves, baskets, appliances', collections: ['fittings'],
    items: known => offered(known, 'fittings').filter(e => e.id !== 'void').map(e => ({ ...base(e), code: e.item.code, nature: e.item.nature,
      height: { usual: e.item.height, least: e.item.min, most: e.item.max }, stores: e.item.purposes ?? (e.item.purpose ? [e.item.purpose] : []) })) },
  { key: 'storage-pieces', title: 'Storage furniture that is not a wardrobe (chests, sideboards, TV units…): `storage[].piece`', collections: ['piece-presets', 'furniture-kinds'],
    filters: ['type'],
    items: (known, catalog) => [
      ...offered(known, 'furniture-kinds').map(e => ({ ...base(e), type: 'kind' })),
      ...offered(known, 'piece-presets').map(e => ({ ...base(e), type: e.item.category, description: e.item.description, holds: e.item.holds, ...pieceSizes(catalog, e.id) }))] },
  { key: 'kitchen-units', title: 'Kitchen units: `kitchen[].unit`', collections: ['kitchen-presets', 'kitchen-units'], filters: ['type'],
    items: known => [
      ...offered(known, 'kitchen-units').map(e => ({ ...base(e), type: 'unit type', unit: e.item.unit, description: e.item.description })),
      ...offered(known, 'kitchen-presets').map(e => ({ ...base(e), type: e.item.unit, contains: (e.item.parts as readonly (readonly [string])[]).map(p => p[0]).filter(Boolean) }))] },
  { key: 'categories', title: 'Furniture categories and rooms, as Add furniture files them', collections: ['furniture-categories', 'rooms'],
    items: known => [...offered(known, 'furniture-categories').map(e => ({ ...base(e), type: 'category', parent: e.item.parent ?? null, rooms: e.item.rooms ?? [] })),
      ...offered(known, 'rooms').map(e => ({ ...base(e), type: 'room' }))] },
  { key: 'sets', title: 'Ready-made furniture sets (an L kitchen, a laundry wall): `sets[].set`', collections: ['furniture-sets'], filters: ['type'],
    items: known => offered(known, 'furniture-sets').map(e => ({ ...base(e), type: e.item.category, description: e.item.description, rooms: e.item.rooms, shape: e.item.shape })) },
  { key: 'rooms', title: 'Ready-made rooms with sets in them: `room.template`', collections: ['room-templates'], filters: ['type'],
    items: known => offered(known, 'room-templates').map(e => ({ ...base(e), type: e.item.room, layout: e.item.layout, description: e.item.description })) },
  { key: 'shapes', title: 'Wardrobe shapes (a sloped top, under stairs…): `wardrobes[].shape`', collections: ['wardrobe-shapes'],
    items: known => offered(known, 'wardrobe-shapes').map(e => ({ ...base(e), description: e.item.description })) },
  { key: 'sketches', title: 'Ready-made sketches a piece can start from', collections: ['sketch-templates'], filters: ['type'],
    items: known => offered(known, 'sketch-templates').map(e => ({ ...base(e), type: e.item.group })) },
  { key: 'building-methods', title: 'How a piece is built (carcass, joints, back): `build-method` and `methods`', collections: [],
    items: (_known, catalog) => METHODS.families.filter(f => f.inMake).flatMap(family => catalogPort(catalog).offeredMethods(family.key)
      .map(m => ({ id: m.key, name: m.label, type: family.key, family: family.label }))) },
  { key: 'wall-paints', title: 'Wall paints by maker (`room.paint`: its id and colour)', collections: [], filters: ['maker', 'colour'],
    items: () => [...WALL_FINISHES.map(f => ({ id: f.id, name: f.name, type: 'finish' })),
      ...paints.map(p => ({ id: p.id, name: p.name || p.code, maker: PAINT_BRANDS.find(b => b.id === p.brand)?.name ?? p.brand, code: p.code, hex: p.hex, type: p.family }))] },
  { key: 'fixtures', title: 'Toilets, basins and other fixtures on a wall: `room.fixtures`', collections: [],
    items: () => FIXTURES.map(f => ({ id: f.key, name: f.name, description: f.description, types: f.types.map(t => ({ id: t.id, name: t.name, size: t.size })),
      setups: 'setups' in f ? (f.setups as readonly { id: string; name: string }[]).map(s => s.id) : [], finishes: f.finishes })) },
  { key: 'furnishings', title: 'Beds, rugs and other loose furniture: `room.furnishings`', collections: [],
    items: () => FURNISHINGS.map(f => ({ id: f.key, name: f.name, description: f.description, types: f.types.map(t => ({ id: t.id, name: t.name, size: t.size })), finishes: f.finishes })) },
  { key: 'stored-items', title: 'What a wardrobe is planned for (`for`) and what a fitting stores (`purpose`)', collections: [],
    items: () => [...POSSESSIONS.map(p => ({ id: p.key, name: p.label, type: 'possession', usual: p.need.default, most: p.need.max })),
      ...PURPOSES.filter(p => !POSSESSIONS.some(x => x.key === p.key)).map(p => ({ id: p.key, name: p.label, type: 'purpose' }))] },
];
