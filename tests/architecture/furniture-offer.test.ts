import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import { fittingOffered } from '../../src/furniture/domain/wardrobe/fitting-offer';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { FURNITURE } from '../../src/furniture/domain/furniture';
import { furnitureKind } from '../../src/design/domain/furniture/furniture-traits';
import { readyMadeOffer } from '../../src/ideas/domain/ready-made-offer';
import { FURNITURE_CATEGORIES, ROOMS, categoryPath, leafCategories } from '../../src/design/domain/furniture/furniture-taxonomy';
import { PIECE_PRESETS } from '../../src/furniture/domain/piece-presets';
import { createPresetDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { SHAPE_TEMPLATES } from '../../src/furniture/domain/wardrobe/shape/shape-templates';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createAddMenuPresenter } from '../../src/editor/presentation/add-menu-presenter.js';
import { createShapeInspector } from '../../src/furniture/presentation/shape-inspector';
import { storagePieceSize } from '../../src/furniture/domain/catalog/stamp';
import { starterDesignFromUrl } from '../../src/ideas/domain/project/starter-design';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { buildStarterDesign, createFirstPieces } from '../../src/ideas/application/projects/build-starter-design';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { DESIGN_SPEC_VERSION } from '../../src/spec/domain/design-spec';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { FITTINGS } from '../../src/design/domain/wardrobe/fittings';
import { plannerTakes } from '../../src/planner/domain/planner-fittings';
import { KITCHEN_PRESETS, STARTING_KITCHEN_PRESET, createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createAddSuggestions } from '../../src/editor/presentation/add-suggestions.js';
import { KITCHEN_UNITS } from '../../src/design/domain/kitchen/kitchen-units';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { KITCHEN_MODULE, kitchenPresetCategory } from '../../src/furniture/domain/kitchen/kitchen-module';
import { completeProfile } from '../helpers/complete-profile';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
import { worked } from '../helpers/worked';
import { selectionOf } from '../helpers/selection';
import { editsOf } from '../helpers/edits';
const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

/** What Add furniture, the starter links and the first piece of a session offer (B24, furniture-offer.ts). */

const offerOf = (profile: object, business = 'fixture') => {
  const result = resolveCatalog(completeProfile({ ...profile }) as never, { business });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return readyMadeOffer(studioContext(result.catalog));
};
const fixture = (business: string) => {
  const json = readFileSync(new URL(`../fixtures/businesses/${business}.json`, import.meta.url), 'utf8');
  const result = resolveCatalog(deserializeBusinessProfile(json), { business, assets: `/businesses/${business}/` });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return readyMadeOffer(studioContext(result.catalog));
};
const ids = (entries: readonly { id: string }[]) => entries.map(entry => entry.id);
const labels = (entries: readonly { label: string }[]) => entries.map(entry => entry.label);
/** Every card Add furniture can draw, with the kind it makes and the category it is filed under; a kitchen preset's card
 * only where the business offers that preset (B80). */
type Card = { what: string; kind: string; category: string; offered?: (offer: ReturnType<typeof readyMadeOffer>) => boolean };
const cards: Card[] = [
  ...FURNITURE.map(module => ({ what: `module ${module.key}`, kind: module.key as string, category: module.category as string })),
  ...PIECE_PRESETS.map(preset => ({ what: `preset ${preset.id}`, kind: furnitureKind(createPresetDesign(PLATFORM_STUDIO, preset.id)!) as string, category: preset.category as string })),
  ...KITCHEN_PRESETS.map(preset => ({ what: `kitchen preset ${preset.key}`, kind: KITCHEN_MODULE.key, category: kitchenPresetCategory(preset),
    offered: (offer: ReturnType<typeof readyMadeOffer>) => offer.offersKitchenPreset(preset.key) })),
];
const cardOffered = (card: Card, offer: ReturnType<typeof readyMadeOffer>) => offer.offersKind(card.kind) && (card.offered?.(offer) ?? true);

test('the platform offers today\'s lists: every kind, category, room and shape, with today\'s names', () => {
  const offer = readyMadeOffer(platformPort);
  assert.deepEqual(offer.kinds.map(entry => entry.item), FURNITURE);
  assert.deepEqual(offer.categories.map(entry => entry.item), FURNITURE_CATEGORIES);
  assert.deepEqual(labels(offer.categories), FURNITURE_CATEGORIES.map(c => c.label));
  assert.deepEqual(offer.rooms.map(entry => entry.item), ROOMS);
  assert.deepEqual(labels(offer.rooms), ROOMS.map(r => r.label));
  assert.deepEqual(offer.shapes.map(entry => entry.item), SHAPE_TEMPLATES);
  assert.deepEqual(labels(offer.shapes), SHAPE_TEMPLATES.map(t => t.name));
  // Today's tiles: every leaf category, since each holds something.
  assert.deepEqual(offer.tiles.map(entry => entry.item), leafCategories());
  assert.equal(offer.firstKind, 'wardrobe');
  for (const c of FURNITURE_CATEGORIES) assert.deepEqual(offer.categoryPath(c.id), categoryPath(c.id), c.id);
  for (const c of FURNITURE_CATEGORIES) assert.equal(offer.categoryLabel(c.id), c.label);
  for (const room of ROOMS) assert.deepEqual(offer.tilesIn(room.key).map(entry => entry.item), leafCategories().filter(c => (c.rooms as readonly string[]).includes(room.key)), room.key);
  for (const preset of PIECE_PRESETS) assert.ok(offer.offersPreset(preset.id), preset.id);
  assert.ok(!offer.offersPreset('no-such-preset'));
  assert.ok(!offer.offersShape('room'), 'room is the code\'s own shape, never offered as a template');
});

test('kitchen-studio: kitchens only, one tile, the six rooms, a base unit first', () => {
  const offer = fixture('kitchen-studio');
  assert.deepEqual(ids(offer.kinds), ['kitchen']);
  assert.deepEqual(ids(offer.tiles), ['kitchen']);
  assert.deepEqual(labels(offer.tiles), ['Kitchen cabinets']);
  assert.deepEqual(ids(offer.rooms), ['bedroom', 'living', 'hallway', 'kitchen', 'laundry', 'dressing', 'office', 'kids', 'dining', 'bathroom', 'garage', 'under-stairs', 'gym']);
  // No laundry preset among its four (B80), and no wardrobe kind for a dressing (B81): those rooms are in the filter with no tile.
  for (const room of ['bedroom', 'living', 'hallway', 'laundry', 'dressing', 'office', 'kids', 'bathroom', 'under-stairs', 'gym']) assert.deepEqual(ids(offer.tilesIn(room)), [], room);
  // Kitchen cabinets are filed in the kitchen, the dining room (a home bar) and the garage (garage cabinets).
  for (const room of ['kitchen', 'dining', 'garage']) assert.deepEqual(ids(offer.tilesIn(room)), ['kitchen'], room);
  assert.equal(offer.firstKind, 'kitchen');
  assert.ok(!offer.offersKind('wardrobe'));
  for (const preset of PIECE_PRESETS) assert.ok(!offer.offersPreset(preset.id), `${preset.id} is a piece of the wardrobe module`);
});

test('minimal: dressings only, no kitchen, and the regular shape alone', () => {
  const offer = fixture('minimal');
  assert.deepEqual(ids(offer.kinds), ['wardrobe']);
  // Dressings only (B81): one tile in one room, the wardrobe kind still offered (the dressing units are its pieces).
  assert.deepEqual(labels(offer.tiles), ['Dressings']);
  assert.deepEqual(ids(offer.rooms), ['dressing']);
  assert.deepEqual(ids(offer.tilesIn('dressing')), ['dressings']);
  assert.deepEqual(labels(offer.shapes), ['Regular']);
  assert.equal(offer.firstKind, 'wardrobe');
  assert.ok(!offer.offersKind('kitchen'));
  assert.equal(starter('starter=wardrobe&width=240&shape=alcove', offer), null, '?shape=alcove is refused');
  const sheet = addSheet(offer);
  assert.deepEqual([sheet.wardrobe, sheet.kitchen, sheet.shapes, sheet.padShapes], [true, false, ['regular'], ['regular']]);
});

test('joinery: every kind, its own category and room names', () => {
  const offer = fixture('joinery');
  assert.deepEqual(ids(offer.kinds), ['wardrobe', 'kitchen']);
  assert.deepEqual(ids(offer.tiles), leafCategories().map(c => c.id));
  // The categories and rooms added with the ready-made rooms keep the platform's names: the studio has not renamed them.
  assert.deepEqual(labels(offer.tiles), ['Armoires', 'Commodes', 'Buffets et meubles TV', 'Display and drinks cabinets', 'Bookcases and shelving', 'Desks',
    'Benches and window seats', 'Meubles à chaussures', 'Cupboards and lockers', 'Kids\' storage', 'Bathroom cabinets', 'Cuisines', 'Buanderie', 'Dressings']);
  assert.deepEqual(labels(offer.rooms), ['Chambre', 'Salon', 'Entrée', 'Cuisine', 'Buanderie', 'Dressing', 'Home office', 'Kids\' room', 'Dining room', 'Bathroom', 'Garage', 'Under the stairs', 'Home gym']);
  assert.deepEqual(offer.categoryPath('wardrobe'), ['Furniture', 'Cabinets and storage'], 'the parents keep the registry\'s names');
  assert.equal(offer.shapes.length, SHAPE_TEMPLATES.length);
});

test('every tile a fixture offers holds at least one card of an offered kind', () => {
  for (const business of ['joinery', 'kitchen-studio', 'minimal']) {
    const offer = fixture(business);
    for (const tile of offer.tiles) {
      assert.ok(cards.some(card => card.category === tile.id && cardOffered(card, offer)), `${business}: ${tile.id} holds nothing`);
    }
    // And no category that holds a card of an offered kind is missing a tile, where the category is offered.
    for (const card of cards.filter(card => cardOffered(card, offer))) {
      if (offer.categories.some(c => c.id === card.category)) assert.ok(offer.tiles.some(t => t.id === card.category), `${business}: ${card.what}`);
    }
  }
});

test('a business\'s names: tiles, rooms, shapes and the path use them, a parent it does not offer included', () => {
  const offer = offerOf({ collections: {
    'furniture-categories': { allow: ['wardrobe', 'kitchen'], labels: { wardrobe: 'Armoires', furniture: 'Mobilier' } },
    rooms: { labels: { bedroom: 'Chambre' } },
    'wardrobe-shapes': { allow: ['regular', 'sloped'], labels: { sloped: 'Mansardé' } },
  } });
  assert.deepEqual(labels(offer.tiles), ['Armoires', 'Kitchen cabinets']);
  assert.equal(offer.categoryLabel('wardrobe'), 'Armoires');
  assert.ok(!offer.categories.some(c => c.id === 'furniture'), 'the root is not offered');
  assert.deepEqual(offer.categoryPath('wardrobe'), ['Mobilier', 'Cabinets and storage'],
    'a parent the business does not offer still names the path, under the business\'s name');
  assert.equal(offer.categoryLabel('furniture'), 'Mobilier');
  assert.equal(labels(offer.rooms)[0], 'Chambre');
  assert.deepEqual(labels(offer.shapes), ['Regular', 'Mansardé']);
  assert.ok(offer.offersShape('sloped') && !offer.offersShape('attic'));
  const named = offerOf({ collections: { 'furniture-categories': { labels: { furniture: 'Mobilier', 'cabinets-storage': 'Rangements' } } } });
  assert.deepEqual(named.categoryPath('chests'), ['Mobilier', 'Rangements']);
});

test('the room filter: offered rooms only; a tile shows under each room it is filed in, and every tile under all', () => {
  const offer = offerOf({ collections: { rooms: { allow: ['bedroom', 'kitchen'] } } });
  assert.deepEqual(ids(offer.rooms), ['bedroom', 'kitchen']);
  assert.deepEqual(ids(offer.tilesIn('bedroom')), ['wardrobe', 'chests', 'desks', 'benches', 'dressings']);
  assert.deepEqual(ids(offer.tilesIn('kitchen')), ['kitchen']);
  // Sideboards are filed only in the living room, which is not offered: they show under All rooms alone.
  assert.ok(ids(offer.tilesIn('all')).includes('sideboards'));
  assert.ok(!offer.rooms.some(room => room.id === 'living'));
});

test('a category that is not offered is no tile, even when it holds an offered kind', () => {
  const offer = offerOf({ collections: { 'furniture-categories': { retired: ['chests'] } } });
  assert.ok(!ids(offer.tiles).includes('chests'));
  assert.ok(offer.offersPreset(PIECE_PRESETS.find(p => p.category === 'chests')!.id), 'its preset\'s kind is still offered');
});

// ----- The Add sheet draws only what is offered (add-menu-presenter.js). -------------------------------------------------

/** Renders the Add sheet's cards with a minimal stand-in for the DOM (as wall-add-menu.test.cjs does). */
function addSheet(offer: ReturnType<typeof readyMadeOffer>) {
  const node = () => ({ innerHTML: '', textContent: '', dataset: {}, scrollLeft: 0, prepend() {}, querySelector: () => null,
    querySelectorAll: () => [], ownerDocument: { createElement: () => ({ className: '', textContent: '' }) } });
  const categories = node(), products = node(), shapes = node();
  const browser = { querySelectorAll: () => [], querySelector: (selector: string) => selector === '.mobile-add-categories' ? categories : selector === '.mobile-add-products' ? products : null };
  const elements: Record<string, unknown> = {
    '#add-intent': node(), '#padd': node(), '#padd2': node(), '#more-count': node(), '#padd-shapes': shapes, '#launch-wizard': { click() {} },
    '#pop2': { dataset: { addContext: 'kitchen' }, querySelector: (selector: string) => selector === '.mobile-add-browser' ? browser : null, querySelectorAll: () => [] },
  };
  const state = createEditorState(platformPort);
  createAddMenuPresenter({ studioCtx: PLATFORM_STUDIO, $: (id: string) => elements[id], model: { activeCabinet: () => ({ state, chosen: nothingChosen() }) } as never,
    geometry: createWardrobeGeometry(PLATFORM_STUDIO, () => state) as never, addCabinet: () => {}, kitchenProducts: () => '<button data-product-category="kitchen" data-kitchen-card></button>',
    offer, startOf: preset => storagePieceSize(platformPort, preset) }).renderAddChoices();
  const attrs = (html: string, name: string) => [...html.matchAll(new RegExp(`${name}="([^"]*)"`, 'g'))].map(match => match[1]);
  return { wardrobe: products.innerHTML.includes('data-add-wardrobe'), kitchen: products.innerHTML.includes('data-kitchen-card'),
    shapes: attrs(products.innerHTML, 'data-add-shape'), shapeNames: [...shapes.innerHTML.matchAll(/<span>([^<]*)<\/span>/g)].map(m => m[1]),
    padShapes: attrs(shapes.innerHTML, 'data-add-shape'),
    // Each category's empty carcass card (C5) is its first piece's, marked data-add-empty: counted apart.
    presets: [...products.innerHTML.matchAll(/data-add-piece="([^"]*)"(?! data-add-empty)/g)].map(m => m[1]),
    empties: [...products.innerHTML.matchAll(/data-add-piece="([^"]*)" data-add-empty/g)].map(m => m[1]) };
}

test('the Add sheet: kitchen-studio draws no wardrobe, shape or storage card; minimal no kitchen card and only Regular', () => {
  const platform = addSheet(readyMadeOffer(platformPort));
  assert.ok(platform.wardrobe && platform.kitchen);
  assert.deepEqual(platform.shapes, SHAPE_TEMPLATES.map(t => t.id));
  assert.deepEqual(platform.padShapes, SHAPE_TEMPLATES.map(t => t.id));
  assert.deepEqual(platform.presets, PIECE_PRESETS.map(p => p.id));
  assert.deepEqual(platform.empties, [...new Set(PIECE_PRESETS.map(p => p.category))].map(c => PIECE_PRESETS.find(p => p.category === c)!.id), 'each category\'s empty carcass');

  const kitchen = addSheet(fixture('kitchen-studio'));
  assert.deepEqual([kitchen.wardrobe, kitchen.kitchen, kitchen.shapes, kitchen.padShapes, kitchen.presets], [false, true, [], [], []]);

  const minimal = addSheet(offerOf({ collections: { 'furniture-kinds': { allow: ['wardrobe'] }, 'wardrobe-shapes': { allow: ['regular'] } } }));
  assert.deepEqual([minimal.wardrobe, minimal.kitchen, minimal.shapes, minimal.padShapes], [true, false, ['regular'], ['regular']]);
  assert.deepEqual(minimal.presets, PIECE_PRESETS.map(p => p.id), 'which presets are offered is B23\'s');

  const named = addSheet(offerOf({ collections: { 'wardrobe-shapes': { labels: { sloped: 'Mansardé' } } } }));
  assert.ok(named.shapeNames.includes('Mansardé') && !named.shapeNames.includes('Sloped'), 'shape cards use the business\'s names');
});

// ----- Starter links, the first piece of a session, and saved designs. ----------------------------------------------------

// The offer is required (B63): absent here, the platform's.
const starter = (query: string, offer = readyMadeOffer(platformPort)) => starterDesignFromUrl(new URL('https://example.test/editor/?' + query), offer);
const WARDROBE_LINK = 'starter=wardrobe&width=240&shape=regular';

test('starter links: a kind, shape or preset\'s kind the business does not offer is refused; without an offer, as today', () => {
  const platform = readyMadeOffer(platformPort), kitchenStudio = fixture('kitchen-studio');
  const minimal = offerOf({ collections: { 'furniture-kinds': { allow: ['wardrobe'] }, 'wardrobe-shapes': { allow: ['regular'] } } });
  const preset = PIECE_PRESETS[0]!.id;
  for (const query of [WARDROBE_LINK, 'starter=wardrobe&width=240&shape=alcove', 'starter=kitchen', `starter=piece&preset=${preset}`, 'starter=other']) {
    assert.deepEqual(starter(query, platform), starter(query), `the platform offers what the link alone gives: ${query}`);
  }
  assert.deepEqual(starter(WARDROBE_LINK), { kind: 'wardrobe', width: 240, shape: 'regular' });
  assert.equal(starter(WARDROBE_LINK, kitchenStudio), null, 'kitchen-studio opens no wardrobe');
  assert.equal(starter(`starter=piece&preset=${preset}`, kitchenStudio), null, 'a storage piece is a piece of the wardrobe module');
  assert.deepEqual(starter('starter=kitchen', kitchenStudio), { kind: 'kitchen' });
  assert.equal(starter('starter=wardrobe&width=240&shape=alcove', minimal), null, 'minimal refuses a shape it does not offer');
  assert.deepEqual(starter(WARDROBE_LINK, minimal), { kind: 'wardrobe', width: 240, shape: 'regular' });
  assert.equal(starter('starter=kitchen', minimal), null);
});

test('the first piece of an empty session: today\'s wardrobe on the platform, a base unit where kitchens come first', () => {
  const today = { wardrobes: [{ id: 1, name: 'Wardrobe 1', x: 0, y: 0, z: 0, angle: 0, state: createEditorState(platformPort), chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 };
  const platform = readyMadeOffer(platformPort).firstKind;
  assert.deepEqual(createEditorModel(platformPort, undefined, undefined, platform).scene, createEditorModel(platformPort, today).scene, 'deep-equal to today\'s scene');
  assert.deepEqual(createEditorModel(platformPort).scene, createEditorModel(platformPort, today).scene, 'the default is unchanged');

  const kitchen = createEditorModel(platformPort, undefined, undefined, fixture('kitchen-studio').firstKind).scene;
  assert.equal(kitchen.wardrobes.length, 1);
  assert.equal(furnitureKind(kitchen.wardrobes[0]!.state), 'kitchen');
  assert.equal(kitchen.wardrobes[0]!.state.unit, 'base');
  assert.deepEqual(kitchen, createEditorModel(platformPort, createFirstPieces({ studioCtx: platformPort }).kitchen()!).scene, 'the base unit a kitchen starter link makes');
  const link = buildStarterDesign({ kind: 'kitchen' }, 'first', PLATFORM_OFFER);
  assert.deepEqual(projectToScene(link!)!.wardrobes, projectToScene(sceneToProject(link!, kitchen))!.wardrobes,
    'the same unit as buildStarterDesign({ kind: \'kitchen\' })');
});

test('saved designs open whatever the business offers: a wardrobe under kitchen-studio, a sloped wardrobe under minimal', () => {
  const built = buildFromSpec({ specVersion: DESIGN_SPEC_VERSION, wardrobes: [{ width: 200, shape: 'sloped' }] }, 'saved', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, built.ok ? '' : JSON.stringify(built.problems));
  const json = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(built.project);
  for (const business of ['kitchen-studio', 'minimal']) {
    const profile = deserializeBusinessProfile(readFileSync(new URL(`../fixtures/businesses/${business}.json`, import.meta.url), 'utf8'));
    const result = resolveCatalog(profile, { business, assets: `/businesses/${business}/` });
    assert.ok(result.ok);
    const scene = projectToScene(createProjectCodec({ studioCtx: studioContext(result.catalog) }).deserializeProject(json))!, model = createEditorModel(platformPort, scene);
    assert.equal(model.activeCabinet().state.shape?.template, 'sloped', `${business}: it keeps its sloped top`);
    assert.equal(furnitureKind(model.activeCabinet().state), 'wardrobe');
    // It edits and duplicates as before: the toolbar and the duplicate are its module's, not the offer's.
    const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort });
    assert.ok(commands.addCabinet(true), `${business}: the wardrobe duplicates`);
    assert.equal(model.scene.wardrobes.length, 2);
    assert.equal(model.scene.wardrobes[1]!.state.shape?.template, 'sloped');
  }
});

// ----- The Shape tool offers the business's shapes, and a piece's own (shape-inspector.ts). ----------------------------

test('the Shape tool: minimal shows Regular, and a saved sloped wardrobe keeps its own chip', () => {
  const chipsOf = (offer: ReturnType<typeof readyMadeOffer> | undefined, template?: 'sloped') => {
    const model = createEditorModel(platformPort);
    const nodes = new Map<string, { innerHTML: string; textContent: string; open: boolean }>();
    const $ = (selector: string) => nodes.get(selector) ?? nodes.set(selector, { innerHTML: '', textContent: '', open: false }).get(selector)!;
    const inspector = createShapeInspector({ studioCtx: PLATFORM_STUDIO, dom: { $ } as never, model, sceneCommands: createSceneCommands(() => model.scene, { studioCtx: platformPort }), picking: {} as never,
      selectionState: selectionOf(model), ...editsOf(model), callbacks: {}, offer: offer ?? readyMadeOffer(platformPort) });
    if (template) inspector.chooseTemplate(template);
    inspector.render();
    const html = $('#shape-templates').innerHTML;
    return { ids: [...html.matchAll(/data-template="([^"]*)"/g)].map(m => m[1]), on: [...html.matchAll(/shape-chip on" data-template="([^"]*)"/g)].map(m => m[1]),
      names: [...html.matchAll(/<span>([^<]*)<\/span>/g)].map(m => m[1]) };
  };
  const minimal = fixture('minimal');
  assert.deepEqual(chipsOf(minimal).ids, ['regular']);
  const sloped = chipsOf(minimal, 'sloped');
  assert.deepEqual(sloped.ids, ['regular', 'sloped']);
  assert.deepEqual(sloped.on, ['sloped'], 'its own shape is shown as on');
  assert.deepEqual(sloped.names, ['Regular', 'Sloped'], 'under the registry\'s name');
  assert.deepEqual(chipsOf(undefined).ids, SHAPE_TEMPLATES.map(t => t.id), 'the platform: every shape');
  const named = chipsOf(offerOf({ collections: { 'wardrobe-shapes': { labels: { sloped: 'Mansardé' } } } }));
  assert.ok(named.names.includes('Mansardé') && !named.names.includes('Sloped'), 'the business\'s names');
});

/** B23: what goes in a piece. */

test('the platform offers every fitting, kitchen preset and storage piece, and no fitting limit', () => {
  const offer = readyMadeOffer(platformPort);
  assert.deepEqual(offer.fittings.map(entry => entry.item), FITTINGS);
  for (const f of FITTINGS) assert.ok(offer.offersFitting(f.key), f.key);
  assert.equal(offer.fittingLimit, undefined, 'the planner is told nothing new on the platform');
  assert.deepEqual(offer.kitchenPresets.map(entry => entry.item), KITCHEN_PRESETS);
  for (const preset of KITCHEN_PRESETS) assert.ok(offer.offersKitchenPreset(preset.key), preset.key);
  assert.ok(!offer.offersKitchenPreset('no-such-preset'));
  assert.ok(!offer.offersFitting('no-such-fitting'), 'a kind the registry does not know is never offered');
  assert.ok(!plannerTakes(PLATFORM_STUDIO, {}, 'no-such-fitting') && !fittingOffered(undefined, 'no-such-fitting'));
});

test('kitchen-studio: its four kitchen presets and its own unit type\'s card, every fitting but two appliances and the flap', () => {
  const offer = fixture('kitchen-studio');
  assert.deepEqual(ids(offer.kitchenPresets), ['base', 'drawers', 'upper', 'tall', 'b:kitchen-studio:b45']);
  assert.deepEqual(labels(offer.kitchenPresets), ['Base cabinet', 'Drawer unit', 'Wall cabinet', 'Tall cabinet', 'Base 45']);
  assert.ok(offer.offersKitchenPreset('b:kitchen-studio:b45'));
  assert.ok(!offer.offersKitchenPreset('oven-tower'));
  // B47: it retires the microwave and the dishwasher; B48: it offers no lift fitting, so no flap. Every other fitting stays.
  assert.deepEqual(offer.fittingLimit, FITTINGS.map(f => f.key).filter(k => k !== 'microwave' && k !== 'dishwasher' && k !== 'flap'));
  assert.ok(!offer.offersFitting('microwave') && !offer.offersFitting('dishwasher') && !offer.offersFitting('flap') && offer.offersFitting('oven'));
});

test('minimal: nine wardrobe fittings, told to Auto design; free space is never refused', () => {
  const offer = fixture('minimal');
  const nine = ['drawer', 'sdrawer', 'shelf', 'short', 'long', 'shoe', 'shoepull', 'folded', 'seasonal'];
  assert.deepEqual(ids(offer.fittings), nine, 'registry order');
  assert.deepEqual(offer.fittingLimit, nine);
  for (const kind of ['pants', 'basket', 'lift', 'cupboard', 'oven']) assert.ok(!offer.offersFitting(kind), kind);
  assert.ok(offer.offersFitting('void'));
  // The storage pieces it offers are the dressings alone (B81), each taking only offered fittings.
  assert.deepEqual(PIECE_PRESETS.filter(preset => offer.offersPreset(preset.id)).map(preset => preset.id),
    PIECE_PRESETS.filter(preset => preset.category === 'dressings').map(preset => preset.id));
});

test('a storage piece needs piece-presets to offer it; a kitchen preset its unit and every fitting in its parts', () => {
  const offer = offerOf({ collections: { 'piece-presets': { allow: ['chest'] } } });
  assert.deepEqual(PIECE_PRESETS.filter(p => offer.offersPreset(p.id)).map(p => p.id), ['chest']);
  assert.deepEqual(labels(offer.tiles), ['Wardrobes', 'Chests of drawers', 'Kitchen cabinets', 'Laundry'], 'a tile with no offered preset is gone');
  const noDrawer = offerOf({ collections: { fittings: { retired: ['drawer'] } } });
  assert.ok(!noDrawer.offersKitchenPreset('drawers') && !noDrawer.offersKitchenPreset('oven-tower') && !noDrawer.offersKitchenPreset('oven-under'), 'drawers in their parts');
  assert.ok(noDrawer.offersKitchenPreset('base'));
  assert.equal(noDrawer.kitchenPresets.length, KITCHEN_PRESETS.length - 3);
  const noTall = offerOf({ collections: { 'kitchen-units': { allow: ['base', 'upper'] } } });
  assert.deepEqual(KITCHEN_PRESETS.filter(p => p.unit === 'tall').filter(p => noTall.offersKitchenPreset(p.key)), []);
});

test('a kitchen starts from the starting preset, a plain unit of the first unit type', () => {
  assert.equal(STARTING_KITCHEN_PRESET.key, 'base');
  assert.equal(STARTING_KITCHEN_PRESET.unit, KITCHEN_UNITS[0].key);
  const scene = createFirstPieces({ studioCtx: platformPort }).kitchen();
  assert.ok(scene);
  assert.equal(scene.wardrobes.length, 1);
  assert.equal(scene.wardrobes[0]!.state.unit, STARTING_KITCHEN_PRESET.unit);
});

test('Auto design on the platform: the planner configuration has no fittings key, the same with or without the offer', () => {
  const offer = readyMadeOffer(platformPort);
  const states = [createEditorState(platformPort), Object.assign(createEditorState(platformPort), { w: 100 }), { ...createEditorState(platformPort), ...createPresetDesign(PLATFORM_STUDIO, 'chest') }];
  for (const state of states) {
    const before = createWardrobeGeometry(PLATFORM_STUDIO, () => state as never).plannerConfig();
    const after = createWardrobeGeometry(PLATFORM_STUDIO, () => state as never, undefined, { fittings: offer.fittingLimit }).plannerConfig();
    assert.ok(!('fittings' in after));
    assert.deepEqual(after, before);
  }
});

test('plannerTakes: the storage preset\'s fittings and the offered ones; free space always', () => {
  assert.ok(plannerTakes(PLATFORM_STUDIO, {}, 'pants') && plannerTakes(PLATFORM_STUDIO, {}, 'void'));
  assert.ok(!plannerTakes(PLATFORM_STUDIO, { piecePreset: 'chest' }, 'short'), 'a chest takes no rail');
  assert.ok(plannerTakes(PLATFORM_STUDIO, { piecePreset: 'chest' }, 'drawer'));
  assert.ok(!plannerTakes(PLATFORM_STUDIO, { fittings: ['shelf'] }, 'pants') && plannerTakes(PLATFORM_STUDIO, { fittings: ['shelf'] }, 'shelf'));
  assert.ok(plannerTakes(PLATFORM_STUDIO, { fittings: ['shelf'] }, 'void'));
  assert.ok(!plannerTakes(PLATFORM_STUDIO, { piecePreset: 'chest', fittings: ['shelf', 'short'] }, 'short'), 'both rules hold');
});

test('Add item in a kitchen unit keeps to the offered fittings; the Divider stays', () => {
  const offer = offerOf({ collections: { fittings: { retired: ['drawer'] } } });
  const state = { ...createEditorState(platformPort), ...createKitchenDesign(PLATFORM_STUDIO, 'base') } as never;
  const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state);
  const all = createAddSuggestions(PLATFORM_STUDIO, worked(() => state), geometry, PLATFORM_OFFER.offersFitting).addSuggestions().list.map(card => card.k);
  const offered = createAddSuggestions(PLATFORM_STUDIO, worked(() => state), geometry, offer.offersFitting).addSuggestions().list.map(card => card.k);
  assert.ok(all.includes('drawer'));
  assert.deepEqual(offered, all.filter(k => k !== 'drawer'));
  assert.ok(offered.includes('divider'));
});

test('one rule for an offered fitting: the offer, Auto design and the add command answer alike', () => {
  const limit = ['shelf', 'drawer'] as const;
  for (const kind of [...FITTINGS.map(f => f.key), 'no-such-fitting']) {
    assert.equal(plannerTakes(PLATFORM_STUDIO, { fittings: limit }, kind), fittingOffered(limit, kind), kind);
    assert.equal(plannerTakes(PLATFORM_STUDIO, {}, kind), fittingOffered(undefined, kind), kind);
  }
  const offer = offerOf({ collections: { fittings: { allow: [...limit] } } });
  for (const f of FITTINGS) assert.equal(offer.offersFitting(f.key), fittingOffered(offer.fittingLimit, f.key), f.key);
  assert.ok(fittingOffered(limit, 'void') && !fittingOffered(limit, 'pants'));
});
