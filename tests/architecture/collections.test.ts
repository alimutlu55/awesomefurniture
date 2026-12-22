import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import { platformStudio, studioContext } from '../../src/domain/catalog/studio-context';
import assert from 'node:assert/strict';
import { COLLECTIONS as REAL, collection } from '../../src/domain/catalog/collections';
import { collectionRegistry, defineCollection, everyKind, type AnyCollection } from '../../src/domain/catalog/collection-registry';
import { resolveCollection, type CollectionChoice, type ResolvedCollection } from '../../src/domain/catalog/resolve-collection';
import { checkField, type FieldDescriptor } from '../../src/domain/construction/field-descriptors';
import { FURNITURE } from '../../src/domain/furniture/furniture';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { KITCHEN_PRESETS } from '../../src/domain/kitchen/kitchen-design';
import { KITCHEN_UNITS } from '../../src/domain/kitchen/kitchen-units';
import { KITCHEN_UNIT_TYPES } from '../../src/domain/kitchen/kitchen-unit-types';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import { decorCatalog } from '../../src/domain/materials/decor-catalog';
import { ACCESSORY_FINISH_CATALOG, boardFinishGroups, materialZoneFields, resolveMaterials } from '../../src/domain/materials/configured-materials';
import { HANDLE_FINISH_CATALOG } from '../../src/domain/hardware/handles-hardware';
import { FRONT_OVERLAYS, FRONT_STYLES, resolveFronts } from '../../src/domain/wardrobe/front-styles';
import { HANDLES, resolveHandle } from '../../src/domain/wardrobe/handles';
import { DEFAULT_HINGE, HINGES } from '../../src/domain/wardrobe/hinges';
import { PANEL_LAYOUTS, SLIDING_LEAF_BUILDS, SLIDING_SYSTEMS } from '../../src/domain/wardrobe/sliding-doors';
import { FITTINGS } from '../../src/domain/wardrobe/fittings';
import { PIECE_STYLES } from '../../src/domain/furniture/piece-styles';
import { PIECE_PRESETS } from '../../src/domain/furniture/piece-presets';
import { FURNITURE_CATEGORIES, ROOMS } from '../../src/domain/furniture/furniture-taxonomy';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { SKETCH_CATALOG } from '../../src/domain/sketch/sketch-catalog';
import { SHAPE_TEMPLATES } from '../../src/domain/wardrobe/shape/shape-templates';
import { PLATFORM_MATERIAL_FAMILIES } from '../../src/domain/materials/decor-types';
import { HARDWARE } from '../../src/domain/hardware/hardware-registry';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { completeCollection } from '../helpers/complete-profile';
import { FURNITURE_SETS } from '../../src/domain/sets/furniture-sets';
import { ROOM_TEMPLATES } from '../../src/domain/rooms/room-templates';
import { HOB_KINDS } from '../../src/domain/kitchen/hob-kinds';
import { DRAWER_INSERTS } from '../../src/domain/wardrobe/drawer-inserts';
import { QUALITY_LEVELS } from '../../src/domain/quality/quality-levels';
const platformPort = studioContext(platformCatalog());

/**
 * The collection registry: the libraries a business could narrow or extend, each reading
 * today's registry, and the four operations on them.
 */

// What each collection reads, and the field that is each item's id there.
const REGISTRIES: Record<string, { items: readonly object[]; id: string }> = {
  'materials': { items: decorCatalog, id: 'id' },
  'handle-finishes': { items: HANDLE_FINISH_CATALOG, id: 'key' },
  'accessory-finishes': { items: ACCESSORY_FINISH_CATALOG, id: 'key' },
  'front-styles': { items: FRONT_STYLES, id: 'key' },
  'front-overlays': { items: FRONT_OVERLAYS, id: 'key' },
  'handles': { items: HANDLES, id: 'key' },
  'hinges': { items: HINGES, id: 'key' },
  'sliding-systems': { items: SLIDING_SYSTEMS, id: 'key' },
  'fittings': { items: FITTINGS, id: 'key' },
  'kitchen-units': { items: KITCHEN_UNIT_TYPES, id: 'id' },
  'kitchen-presets': { items: KITCHEN_PRESETS, id: 'key' },
  'piece-presets': { items: PIECE_PRESETS, id: 'id' },
  'furniture-kinds': { items: FURNITURE, id: 'key' },
  'furniture-categories': { items: FURNITURE_CATEGORIES, id: 'id' },
  'rooms': { items: ROOMS, id: 'key' },
  'wardrobe-shapes': { items: SHAPE_TEMPLATES, id: 'id' },
  'sketch-templates': { items: SKETCH_CATALOG, id: 'id' },
  'material-families': { items: PLATFORM_MATERIAL_FAMILIES, id: 'id' },
  'sliding-leaf-builds': { items: SLIDING_LEAF_BUILDS, id: 'key' },
  'panel-layouts': { items: PANEL_LAYOUTS, id: 'key' },
  // B48: one generated collection per hardware entry that declares one, reading the entry's own variants.
  ...Object.fromEntries(HARDWARE.filter(entry => entry.collection).map(entry => [entry.collection!.key, { items: entry.variants!, id: 'key' }])),
  'furniture-sets': { items: FURNITURE_SETS, id: 'id' },
  'room-templates': { items: ROOM_TEMPLATES, id: 'id' },
  'hob-kinds': { items: HOB_KINDS, id: 'key' },
  'piece-styles': { items: PIECE_STYLES, id: 'key' },
  'drawer-inserts': { items: DRAWER_INSERTS, id: 'key' },
  'quality-levels': { items: QUALITY_LEVELS, id: 'key' },
};
const COLLECTIONS: readonly AnyCollection[] = REAL;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const resolved = (c: AnyCollection, choice: CollectionChoice = {}, business = 'acme'): ResolvedCollection<any> => {
  const result = resolveCollection(c, completeCollection(c, choice), { business }, PLATFORM_STUDIO);
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return result.collection;
};

test('the collections are registered in order, with unique keys', () => {
  assert.deepEqual(COLLECTIONS.map(c => c.key), Object.keys(REGISTRIES));
  assert.equal(new Set(COLLECTIONS.map(c => c.key)).size, COLLECTIONS.length);
  assert.equal(collection('hinges').label, 'Hinges');
  assert.throws(() => collection('nothing' as never), /Unknown collection/);
});

test('every collection is sound: ids, labels, layers and pictures', () => {
  for (const c of COLLECTIONS) {
    const entries = resolved(c).known, ids = entries.map(e => e.id);
    assert.ok(entries.length > 0, `${c.key} has items`);
    assert.equal(new Set(ids).size, ids.length, `${c.key}: ids are unique`);
    for (const e of entries) {
      assert.ok(e.id !== '' && e.label !== '', `${c.key}: ${e.id} has an id and a label`);
      assert.equal(e.layer, 'platform');
      if (!e.picture) continue;
      if ('colour' in e.picture) assert.match(e.picture.colour, /^#[0-9a-fA-F]{6}$/, `${c.key}.${e.id} picture colour`);
      else assert.match(e.picture.image, /^\/[a-z0-9/_.-]+$/i, `${c.key}.${e.id} picture image`);
    }
  }
});

test('no copies: each collection reads its registry, the very objects in its order', () => {
  for (const c of COLLECTIONS) {
    const registry = REGISTRIES[c.key]!, entries = resolved(c).known;
    assert.equal(entries.length, registry.items.length, c.key);
    entries.forEach((entry, i) => {
      assert.equal(entry.item, registry.items[i], `${c.key}[${i}] is the registry's own object`);
      assert.equal(entry.id, (registry.items[i] as Record<string, unknown>)[registry.id], `${c.key}[${i}] id`);
    });
  }
});

// What today's creators give a new piece, read through today's resolvers.
const newPieces: Record<string, EditorDesign> = { wardrobe: createInitialDesign(), kitchen: createKitchenDesign(PLATFORM_STUDIO, KITCHEN_UNITS[0].key) };
const expected = (design: EditorDesign) => {
  const materials = resolveMaterials(design), fronts = resolveFronts(PLATFORM_STUDIO, design);
  return { ...Object.fromEntries(Object.entries(materialZoneFields).map(([zone, field]) => [zone, materials[field]])),
    handles: materials.handleFinish, accessories: materials.internalAccessoryFinish, front: fronts.style, overlay: fronts.overlay,
    handle: resolveHandle(PLATFORM_STUDIO, materials).kind.key, hinge: DEFAULT_HINGE };
};

test('platform defaults are today\'s: read from a new piece of each kind', () => {
  assert.deepEqual(FURNITURE.map(m => m.key), ['wardrobe', 'kitchen']);
  for (const kind of FURNITURE) assert.deepEqual(expected(kind.newDesign(PLATFORM_STUDIO)), expected(newPieces[kind.key]!), kind.key);
  for (const c of COLLECTIONS) {
    for (const slot of c.slots) {
      for (const kind of FURNITURE) {
        if (!slot.kinds(kind.key)) continue;
        const id = slot.platformDefault(kind.newDesign(PLATFORM_STUDIO), platformStudio());
        if (id === undefined) continue;
        const entry = resolved(c).get(id);
        assert.ok(entry, `${c.key}.${slot.key}.${kind.key}: ${id} is an item`);
        assert.ok(!slot.accepts || slot.accepts(entry.item), `${c.key}.${slot.key}.${kind.key}: ${id} is accepted`);
      }
    }
  }
  const defaultOf = (key: string, slot: string, kind: string) => resolved(collection(key as 'materials')).defaultFor(slot, kind);
  // Spelled out only as a cross-check of the reading.
  assert.equal(defaultOf('materials', 'carcass', 'wardrobe'), 'egger-h1318-st10');
  assert.equal(defaultOf('materials', 'fronts', 'wardrobe'), 'egger-h1318-st10');
  assert.equal(defaultOf('materials', 'carcass', 'kitchen'), 'egger-w1100-st9');
  assert.equal(defaultOf('materials', 'fronts', 'kitchen'), 'egger-w1100-st9');
  for (const kind of ['wardrobe', 'kitchen']) {
    assert.equal(defaultOf('handle-finishes', 'handles', kind), 'brushed_brass');
    assert.equal(defaultOf('accessory-finishes', 'accessories', kind), 'anodized_champagne');
    assert.equal(defaultOf('front-styles', 'fronts', kind), 'slab');
    assert.equal(defaultOf('front-overlays', 'fronts', kind), 'full');
    assert.equal(defaultOf('handles', 'fronts', kind), 'bar');
    assert.equal(defaultOf('hinges', 'doors', kind), 'standard');
  }
});

test('zones follow the kind: a worktop and backsplash only for kitchens; backing, drawers and backsplash follow another zone', () => {
  const materials = collection('materials');
  const zoneSlots = (kind: 'wardrobe' | 'kitchen') => materials.slots.filter(s => s.kinds(kind)).map(s => s.key);
  assert.deepEqual(zoneSlots('wardrobe'), boardFinishGroups({ product: 'wardrobe' }, platformPort.offered('materials').map(entry => entry.item)).map(g => g.id));
  assert.deepEqual(zoneSlots('kitchen'), boardFinishGroups({ product: 'kitchen' }, platformPort.offered('materials').map(entry => entry.item)).map(g => g.id));
  assert.ok(!zoneSlots('wardrobe').includes('worktop') && zoneSlots('kitchen').includes('worktop'));
  const wardrobe = resolved(materials);
  for (const zone of ['backing', 'drawers']) assert.equal(wardrobe.defaultFor(zone, 'wardrobe'), undefined, zone + ' follows the carcass');
});

test('every kitchen unit type starts with the same materials, handles and fronts as the first', () => {
  const first = expected(createKitchenDesign(PLATFORM_STUDIO, KITCHEN_UNITS[0].key));
  for (const unit of KITCHEN_UNITS) assert.deepEqual(expected(createKitchenDesign(PLATFORM_STUDIO, unit.key)), first, unit.key);
  for (const preset of KITCHEN_PRESETS) assert.deepEqual(expected(createKitchenDesign(PLATFORM_STUDIO, preset.unit, preset.key)), first, preset.key);
});

test('the real collections resolve unchanged: everything offered, known and defaulted as today', () => {
  for (const c of COLLECTIONS) {
    const r = resolved(c), all = REGISTRIES[c.key]!.items;
    assert.equal(r.offered.length, all.length, c.key);
    assert.equal(r.known.length, all.length, c.key);
    r.offered.forEach((e, i) => assert.equal(e.item, all[i]));
    for (const slot of c.slots) for (const kind of FURNITURE) {
      assert.equal(r.defaultFor(slot.key, kind.key), slot.kinds(kind.key) ? slot.platformDefault(kind.newDesign(PLATFORM_STUDIO), platformStudio()) : undefined, `${c.key}.${slot.key}.${kind.key}`);
    }
    if (c.key === 'materials' || c.key === 'quality-levels' || c.key === 'handles' || c.key === 'hinges' || c.key === 'piece-presets' || c.key === 'kitchen-units' || c.key === 'front-styles' || c.key === 'material-families' || c.key === 'handle-finishes' || c.key === 'accessory-finishes' || c.key === 'panel-layouts' || c.key === 'piece-styles' || c.key === 'furniture-sets' || c.key === 'room-templates' || HARDWARE.some(entry => entry.collection?.key === c.key && entry.ownVariant)) assert.ok(c.ownItem && c.ownItem.fields.length > 0, `${c.key}: declares ownItem fields`);
    else assert.equal(c.ownItem, undefined, `${c.key}: no other real collection declares own items yet`);
  }
});

// ----- The four operations, on a collection of their own. ----------------------------------------------------------------

interface Thing { id: string; name: string; colour: string; tag: 'ok' | 'no'; layer: 'platform' | 'supplier:maker'; grain?: string; code?: string; material?: string; thickness?: number; texture?: string; source?: Thing }
const THINGS: readonly Thing[] = [
  { id: 'egger-a', name: 'Alpha', colour: '#111111', tag: 'ok', layer: 'platform' },
  { id: 'egger-b', name: 'Beta', colour: '#222222', tag: 'ok', layer: 'platform' },
  { id: 'oak-c', name: 'Gamma', colour: '#333333', tag: 'no', layer: 'platform' },
  { id: 'sup-d', name: 'Delta', colour: '#444444', tag: 'ok', layer: 'supplier:maker' },
];
const GRAINS = [{ value: 'vertical', label: 'Vertical' }, { value: 'horizontal', label: 'Horizontal' }] as const;
const OWN_FIELDS: readonly FieldDescriptor[] = [
  { kind: 'text', key: 'name', label: 'Name', maxLength: 30 },
  { kind: 'code', key: 'code', label: 'Product code', maxLength: 12 },
  { kind: 'colour', key: 'colour', label: 'Colour' },
  { kind: 'choice', key: 'grain', label: 'Grain', from: { options: GRAINS } },
  { kind: 'choice', key: 'material', label: 'Made from', from: { collection: 'things', slot: 'main' } },
  { kind: 'number', key: 'thickness', label: 'Thickness', unit: 'mm', min: 10, max: 40, step: 1 },
  { kind: 'asset', key: 'texture', label: 'Texture', optional: true },
];
const things = defineCollection<Thing, 'things'>({
  key: 'things', label: 'Things',
  items: () => THINGS, idOf: t => t.id, labelOf: t => t.name, pictureOf: t => ({ colour: t.colour }),
  layerOf: t => t.layer,
  slots: [
    // Wardrobes start with Alpha, kitchens with Beta; Gamma fills no slot.
    { key: 'main', label: 'Main', kinds: everyKind, accepts: t => t.tag === 'ok', platformDefault: (d) => d.product === 'kitchen' ? 'egger-b' : 'egger-a', assign: (d) => d },
    { key: 'trim', label: 'Trim', kinds: kind => kind === 'kitchen', platformDefault: () => undefined, assign: (d) => d },
  ],
  ownItem: {
    fields: OWN_FIELDS,
    build: (v, id) => ({ id, name: v['name'] as string, colour: v['colour'] as string, tag: 'ok', layer: 'platform',
      source: THINGS[0]!, grain: v['grain'] as string, code: v['code'] as string, material: v['material'] as string, thickness: v['thickness'] as number,
      ...(v['texture'] ? { texture: v['texture'] as string } : {}) }),
    check: (item) => item.thickness === 33 ? [{ path: 'thickness', message: 'is not a stock thickness' }] : [],
  },
});
const lookup = (name: string, id: string, slot?: string) => name === 'things' && THINGS.some(t => t.id === id && (slot !== 'main' || t.tag === 'ok'));
const GOOD_OWN = { id: 'mine', name: 'My oak', code: 'MY-1.a', colour: '#aabbcc', grain: 'vertical', material: 'egger-a', thickness: 18, texture: 'asset:textures/oak.webp' };
const withDefaults = (main: string): CollectionChoice['defaults'] => ({ main: { wardrobe: main, kitchen: main } });
/** A choice made complete (B91: every item allowed or declined, every slot default stated), as a profile states it. */
const complete = (choice: CollectionChoice, c: AnyCollection = things) => completeCollection(c, choice);
const problemsOf = (choice: CollectionChoice, c = things) => {
  const r = resolveCollection(c, complete(choice, c), { business: 'acme', lookup }, PLATFORM_STUDIO);
  assert.ok(!r.ok, 'expected problems');
  return r.ok ? [] : r.problems.map(p => `${p.path}: ${p.message}`);
};
const resolve = (choice: CollectionChoice) => {
  const r = resolveCollection(things, complete(choice), { business: 'acme', lookup }, PLATFORM_STUDIO);
  assert.ok(r.ok, r.ok ? '' : JSON.stringify(r.problems));
  return r.collection;
};
const offered = (r: ResolvedCollection<Thing>) => r.offered.map(e => e.id);

test('a definition is checked: kebab-case keys, unique slots, own fields', () => {
  const base = { label: 'X', items: () => THINGS, idOf: (t: Thing) => t.id, labelOf: (t: Thing) => t.name };
  assert.throws(() => defineCollection({ ...base, key: 'Bad_Key' }), /kebab-case/);
  assert.throws(() => defineCollection({ ...base, key: 'x', slots: [things.slots[0]!, things.slots[0]!] }), /share a key/);
  assert.throws(() => defineCollection({ ...base, key: 'x', ownItem: { fields: [{ kind: 'code', key: 'id', label: 'Id', maxLength: 5 }], build: () => THINGS[0]! } }), /'id'/);
  assert.throws(() => collectionRegistry([things, things]), /share a key/);
});

test('allow: a choice that allows every platform item offers them all; a supplier\'s only when allowed', () => {
  const r = resolve({});
  assert.deepEqual(offered(r), ['egger-a', 'egger-b', 'oak-c']);
  assert.deepEqual(r.known.map(e => e.id), ['egger-a', 'egger-b', 'oak-c', 'sup-d'], 'a supplier item is known, so a saved design keeps opening');
  assert.equal(r.get('sup-d')?.layer, 'supplier:maker');
  assert.equal(r.get('egger-a')?.item, THINGS[0]);
});

test('allow: exact ids, in registry order; a supplier\'s item by its id', () => {
  assert.deepEqual(offered(resolve({ allow: ['egger-b', 'egger-a'], defaults: withDefaults('egger-a') })), ['egger-a', 'egger-b'], 'registry order');
  assert.deepEqual(offered(resolve({ allow: ['oak-c', 'egger-a'], defaults: withDefaults('egger-a') })), ['egger-a', 'oak-c']);
  assert.deepEqual(offered(resolve({ allow: ['sup-d'], defaults: withDefaults('sup-d') })), ['sup-d']);
  assert.deepEqual(offered(resolve({ allow: ['egger-a', 'egger-b', 'oak-c', 'sup-d'] })), ['egger-a', 'egger-b', 'oak-c', 'sup-d']);
});

test('allow: a glob or a layer is refused, since it would offer a new platform item unasked (B91)', () => {
  assert.deepEqual(problemsOf({ allow: ['egger-*', 'egger-a', 'layer:platform', 'layer:supplier:maker'] }).filter(p => p.startsWith('allow')), [
    'allow[0]: must be an exact id: a glob would offer every new item it matches unasked',
    'allow[2]: must be an exact id: a layer would offer every new item of it unasked',
    'allow[3]: must be an exact id: a layer would offer every new item of it unasked',
  ]);
});

test('B91: a choice states every item and every default; one it leaves out is named, never the platform\'s', () => {
  const r = resolveCollection(things, {}, { business: 'acme', lookup }, PLATFORM_STUDIO);
  assert.deepEqual(!r.ok && r.problems.map(p => `${p.path}: ${p.message}`), [
    'allow: is not stated: a profile states every setting',
    'declined: is not stated: a profile states every setting',
    ': "egger-a" is a new platform item; add it to allow or declined',
    ': "egger-b" is a new platform item; add it to allow or declined',
    ': "oak-c" is a new platform item; add it to allow or declined',
    ': "sup-d" is a new platform item; add it to allow or declined',
    'defaults.main.wardrobe: is not stated: a profile states every setting',
    'defaults.main.kitchen: is not stated: a profile states every setting',
  ]);
  const twice = resolveCollection(things, { allow: ['egger-a', 'egger-b'], declined: ['oak-c', 'egger-a', 'sup-d'], defaults: { main: { wardrobe: 'egger-a', kitchen: 'egger-b' } } },
    { business: 'acme', lookup }, PLATFORM_STUDIO);
  assert.deepEqual(!twice.ok && twice.problems, [{ path: 'declined[1]', message: '"egger-a" is already listed at allow[0]' }]);
});

test('allow: an entry that matches nothing is a problem; an explicit empty list offers no platform item', () => {
  assert.deepEqual(problemsOf({ allow: ['egger-a', 'egger-b', 'egger-z'] }), ['allow[2]: matches no item']);
  assert.deepEqual(problemsOf({ allow: ['nothing', 'egger-a', 'nobody'] }).filter(p => p.startsWith('allow')), ['allow[0]: matches no item', 'allow[2]: matches no item']);
  const r = resolve({ allow: [], own: [GOOD_OWN], defaults: withDefaults('b:acme:mine') });
  assert.deepEqual(offered(r), ['b:acme:mine']);
  assert.ok(problemsOf({ allow: [] }).includes('defaults.main.wardrobe: "egger-a" is not offered'));
});

test('own items: namespaced, known and offered after the platform\'s, in the order given', () => {
  const r = resolve({ own: [GOOD_OWN, { ...GOOD_OWN, id: 'second', name: 'Second' }] });
  assert.deepEqual(offered(r), ['egger-a', 'egger-b', 'oak-c', 'b:acme:mine', 'b:acme:second']);
  const entry = r.get('b:acme:mine')!;
  assert.equal(entry.layer, 'own');
  assert.equal(entry.label, 'My oak');
  assert.deepEqual(entry.picture, { colour: '#aabbcc' });
  assert.equal(entry.item.id, 'b:acme:mine');
  assert.ok(Object.isFrozen(entry) && Object.isFrozen(entry.item) && Object.isFrozen(r.offered) && Object.isFrozen(r.known));
  // An own item built from a platform item must not freeze the platform's object.
  assert.equal(entry.item.source, THINGS[0]);
  assert.ok(!Object.isFrozen(THINGS[0]));
  // Another business gets another namespace.
  const other = resolveCollection(things, complete({ own: [GOOD_OWN] }), { business: 'zeta', lookup }, PLATFORM_STUDIO);
  assert.ok(other.ok && other.collection.isKnown('b:zeta:mine') && !other.collection.isKnown('b:acme:mine'));
});

test('own items: every failure names its path', () => {
  assert.deepEqual(problemsOf({ own: [GOOD_OWN, GOOD_OWN] }), ['own[1].id: is already used by own[0]']);
  assert.deepEqual(problemsOf({ own: [{ ...GOOD_OWN, id: 'a b' }] }), ['own[0].id: may only contain letters, digits, . _ and -']);
  assert.deepEqual(problemsOf({ own: [{ ...GOOD_OWN, id: undefined }] }), ['own[0].id: is required']);
  assert.deepEqual(problemsOf({ own: [{ ...GOOD_OWN, name: '<b>Oak</b>' }] }), ['own[0].name: must be plain text: no < or >']);
  assert.deepEqual(problemsOf({ own: [{ ...GOOD_OWN, code: 'has space' }] }), ['own[0].code: may only contain letters, digits, . _ and -']);
  assert.deepEqual(problemsOf({ own: [{ ...GOOD_OWN, colour: '#fff' }] }), ['own[0].colour: must be a colour like #1a2b3c']);
  assert.deepEqual(problemsOf({ own: [{ ...GOOD_OWN, grain: 'diagonal' }] }), ['own[0].grain: must be one of: vertical, horizontal']);
  assert.deepEqual(problemsOf({ own: [{ ...GOOD_OWN, material: 'oak-c' }] }), ['own[0].material: is not an accepted main item of things']);
  assert.deepEqual(problemsOf({ own: [{ ...GOOD_OWN, thickness: 99 }] }), ['own[0].thickness: must be between 10 and 40']);
  assert.deepEqual(problemsOf({ own: [{ ...GOOD_OWN, texture: 'https://example.com/a.png' }] }), ['own[0].texture: must be an asset: reference, never a URL']);
  assert.deepEqual(problemsOf({ own: [{ ...GOOD_OWN, texture: undefined, extra: 1 }] }), ['own[0].extra: is not a field of this item']);
  assert.deepEqual(problemsOf({ own: [GOOD_OWN, { ...GOOD_OWN, id: 'two', name: '' }] }), ['own[1].name: must not be empty']);
  assert.deepEqual(problemsOf({ own: [{ ...GOOD_OWN, thickness: 33 }] }), ['own[0].thickness: is not a stock thickness'], 'the collection\'s own check');
  assert.ok(resolveCollection(things, complete({ own: [{ ...GOOD_OWN, texture: undefined }] }), { business: 'acme', lookup }, PLATFORM_STUDIO).ok, 'an optional field may be left out');
  assert.deepEqual(resolveCollection(things, complete({}), { business: 'a b', lookup }, PLATFORM_STUDIO).ok, false, 'the business name is a code too');
});

test('own items are refused where a collection takes none', () => {
  const plain = defineCollection({ key: 'plain', label: 'Plain', items: () => THINGS, idOf: t => t.id, labelOf: t => t.name });
  assert.deepEqual(problemsOf({ own: [GOOD_OWN] }, plain as never), ['own: this collection takes no items of its own']);
  assert.ok(resolveCollection(plain, complete({ own: [] }, plain), { business: 'acme' }, PLATFORM_STUDIO).ok);
  for (const c of COLLECTIONS) assert.deepEqual(resolveCollection(c, complete({ own: [{ id: 'x' }] }, c), { business: 'acme' }, PLATFORM_STUDIO).ok, false, c.key);
});

test('retire: known, not offered, never a default', () => {
  const r = resolve({ retired: ['oak-c', 'egger-b'], defaults: withDefaults('egger-a') });
  assert.deepEqual(offered(r), ['egger-a']);
  assert.ok(r.isKnown('egger-b') && !r.isOffered('egger-b') && r.get('egger-b')?.item === THINGS[1], 'a retired item stays known');
  assert.deepEqual(problemsOf({ retired: ['egger-z'] }), ['retired[0]: "egger-z" is not an item of this collection']);
  assert.deepEqual(problemsOf({ retired: ['egger-a'] }), ['defaults.main.wardrobe: "egger-a" is retired']);
  assert.deepEqual(problemsOf({ retired: ['egger-a'], defaults: withDefaults('egger-a') }), ['defaults.main.wardrobe: "egger-a" is retired', 'defaults.main.kitchen: "egger-a" is retired']);
  const own = resolve({ own: [GOOD_OWN], retired: ['b:acme:mine'] });
  assert.ok(own.isKnown('b:acme:mine') && !own.isOffered('b:acme:mine'), 'an own item can be retired too');
});

test('defaults: the business\'s, else the platform\'s, per slot and furniture kind', () => {
  const platform = resolve({});
  assert.equal(platform.defaultFor('main', 'wardrobe'), 'egger-a');
  assert.equal(platform.defaultFor('main', 'kitchen'), 'egger-b');
  assert.equal(platform.defaultFor('trim', 'kitchen'), undefined, 'a slot that follows something else has no default');
  assert.equal(platform.defaultFor('trim', 'wardrobe'), undefined);
  assert.equal(platform.defaultFor('nothing', 'wardrobe'), undefined);
  const own = resolve({ own: [GOOD_OWN], defaults: { main: { kitchen: 'b:acme:mine' }, trim: { kitchen: 'egger-a' } } });
  assert.equal(own.defaultFor('main', 'kitchen'), 'b:acme:mine');
  assert.equal(own.defaultFor('main', 'wardrobe'), 'egger-a', 'kinds are set apart');
  assert.equal(own.defaultFor('trim', 'kitchen'), 'egger-a');
  assert.ok(Object.isFrozen(resolve({})));
});

test('defaults: every failure names its path', () => {
  assert.deepEqual(problemsOf({ defaults: { main: { kitchen: 'oak-c' } } }), ['defaults.main.kitchen: the main slot does not accept "oak-c"']);
  assert.deepEqual(problemsOf({ defaults: { trim: { wardrobe: 'egger-a' } } }), ['defaults.trim.wardrobe: the trim slot does not apply to wardrobe']);
  assert.deepEqual(problemsOf({ defaults: { nothing: { wardrobe: 'egger-a' } } }), ['defaults.nothing: no such slot in this collection']);
  assert.deepEqual(problemsOf({ defaults: { main: { laundry: 'egger-a' } } }), ['defaults.main.laundry: is not a kind of furniture']);
  assert.deepEqual(problemsOf({ defaults: { main: { wardrobe: 'egger-z' } } }), ['defaults.main.wardrobe: "egger-z" is not an item of this collection']);
  assert.deepEqual(problemsOf({ allow: ['egger-a'], defaults: { main: { wardrobe: 'egger-b' } } }), [
    'defaults.main.wardrobe: "egger-b" is not offered', 'defaults.main.kitchen: "egger-b" is not offered']);
  assert.deepEqual(problemsOf({ allow: ['egger-a'] }), ['defaults.main.kitchen: "egger-b" is not offered']);
});

test('rename: a renamable collection shows the business\'s name in known and offered; the item stays the registry\'s', () => {
  const named = defineCollection({ ...things, key: 'named', renamable: true });
  const r = resolveCollection(named, complete({ labels: { 'egger-a': 'Armoire', 'oak-c': 'Chêne' }, retired: ['oak-c'] }, named), { business: 'acme', lookup }, PLATFORM_STUDIO);
  assert.ok(r.ok, r.ok ? '' : JSON.stringify(r.problems));
  const { collection: c } = r;
  assert.equal(c.offered[0]!.label, 'Armoire');
  assert.equal(c.known[0]!.label, 'Armoire');
  assert.equal(c.get('egger-a')!.item, THINGS[0], 'the item is the registry\'s own object');
  assert.equal(THINGS[0]!.name, 'Alpha', 'the registry keeps its own name');
  assert.equal(c.get('egger-b')!.label, 'Beta', 'an item without a name keeps the registry\'s');
  assert.equal(c.get('oak-c')!.label, 'Chêne', 'a retired item keeps its business name where it is still shown');
  assert.ok(Object.isFrozen(c.get('egger-a')));
  const own = resolveCollection(named, complete({ own: [GOOD_OWN], labels: { 'b:acme:mine': 'Our oak' } }, named), { business: 'acme', lookup }, PLATFORM_STUDIO);
  assert.ok(own.ok && own.collection.get('b:acme:mine')!.label === 'Our oak', 'an own item is known, so it can be renamed too');
});

test('rename: every failure names its path', () => {
  const named = defineCollection({ ...things, key: 'named', renamable: true });
  assert.deepEqual(problemsOf({ labels: { 'egger-a': 'A' } }), ['labels: this collection cannot be renamed'], 'not renamable');
  assert.ok(resolveCollection(things, complete({ labels: {} }), { business: 'acme', lookup }, PLATFORM_STUDIO).ok, 'an empty list of names is nothing');
  assert.deepEqual(problemsOf({ labels: { 'egger-z': 'Z' } }, named as never), ['labels.egger-z: "egger-z" is not an item of this collection']);
  assert.deepEqual(problemsOf({ labels: { 'egger-a': '' } }, named as never), ['labels.egger-a: must not be empty']);
  assert.deepEqual(problemsOf({ labels: { 'egger-a': 'x'.repeat(41) } }, named as never), ['labels.egger-a: must be at most 40 characters']);
  assert.ok(resolveCollection(named, complete({ labels: { 'egger-a': 'x'.repeat(40) } }, named), { business: 'acme', lookup }, PLATFORM_STUDIO).ok, '40 characters fit');
  assert.deepEqual(problemsOf({ labels: { 'egger-a': '<b>A</b>' } }, named as never), ['labels.egger-a: must be plain text: no < or >']);
});

test('rename: only categories, rooms, wardrobe shapes, furniture sets, room templates and quality levels are renamable', () => {
  assert.deepEqual(COLLECTIONS.filter(c => c.renamable).map(c => c.key), ['furniture-categories', 'rooms', 'wardrobe-shapes', 'furniture-sets', 'room-templates', 'quality-levels']);
  assert.ok(!resolved(collection('wardrobe-shapes')).known.some(e => e.id === 'room'), 'room is the code\'s own shape, never a template');
});

// ----- Field descriptors. ------------------------------------------------------------------------------------------------

test('field descriptors: each kind accepts a good value and refuses bad ones, with the path', () => {
  const field = (descriptor: FieldDescriptor, value: unknown, at?: string) => checkField(descriptor, value, lookup, at);
  const text: FieldDescriptor = { kind: 'text', key: 'name', label: 'Name', maxLength: 10 };
  assert.deepEqual(field(text, 'Oak & ash'), []);
  assert.deepEqual(field(text, '<script>'), [{ path: 'name', message: 'must be plain text: no < or >' }]);
  assert.deepEqual(field(text, 'a\u0007b', 'own[0].name'), [{ path: 'own[0].name', message: 'must not contain control or text-direction characters' }]);
  assert.equal(field(text, 'x'.repeat(11)).length, 1);
  assert.equal(field(text, '  ').length, 1);
  assert.equal(field(text, 4).length, 1);
  for (const bad of ['a\u202eb', 'a\u2066b', 'a\u200fb', 'a\u061cb']) assert.equal(field(text, bad).length, 1, 'text direction ' + bad.charCodeAt(1).toString(16));
  assert.equal(field(text, undefined)[0]?.message, 'is required');
  const code: FieldDescriptor = { kind: 'code', key: 'code', label: 'Code', maxLength: 8 };
  assert.deepEqual(field(code, 'H1318_ST.9-a'.slice(0, 8)), []);
  for (const bad of ['', 'a b', 'ä', 'a/b', 'x'.repeat(9), 5]) assert.equal(field(code, bad).length, 1, String(bad));
  const colour: FieldDescriptor = { kind: 'colour', key: 'colour', label: 'Colour' };
  assert.deepEqual(field(colour, '#a1B2c3'), []);
  for (const bad of ['#fff', 'a1b2c3', '#a1b2c', '#a1b2c3d', 'red', 5]) assert.equal(field(colour, bad).length, 1, String(bad));
  const asset: FieldDescriptor = { kind: 'asset', key: 'texture', label: 'Texture' };
  assert.deepEqual(field(asset, 'asset:textures/oak_1.webp'), []);
  for (const bad of ['https://example.com/a.png', 'asset:../x', 'asset:a/../b', 'asset:/etc/x', 'asset:', 'asset:A.png', 'asset:a//b', 'asset:a b', 'textures/a.png', 'asset:' + 'a'.repeat(200)]) {
    assert.equal(field(asset, bad).length, 1, bad);
  }
  const fixed: FieldDescriptor = { kind: 'choice', key: 'grain', label: 'Grain', from: { options: GRAINS } };
  assert.deepEqual(field(fixed, 'vertical'), []);
  assert.equal(field(fixed, 'diagonal').length, 1);
  const other: FieldDescriptor = { kind: 'choice', key: 'material', label: 'Made from', from: { collection: 'things' } };
  assert.deepEqual(field(other, 'sup-d'), []);
  assert.deepEqual(field(other, 'nothing'), [{ path: 'material', message: 'is not an item of things' }]);
  const optional: FieldDescriptor = { kind: 'asset', key: 'texture', label: 'Texture', optional: true };
  assert.deepEqual(field(optional, undefined), []);
  const number: FieldDescriptor = { kind: 'number', key: 'thickness', label: 'T', unit: 'mm', min: 10, max: 40, step: 1 };
  assert.deepEqual(field(number, 18), []);
  for (const bad of [9, 41, NaN, '18', undefined, 18.37, 18.5]) assert.equal(field(number, bad).length, 1, String(bad));
  const tenths: FieldDescriptor = { kind: 'number', key: 'plinth', label: 'P', unit: 'cm', min: 1, max: 15, step: .1 };
  for (const good of [1, 1.3, 3.3, 7.7, 14.7, 15]) assert.deepEqual(field(tenths, good), [], String(good));
  for (const bad of [3.35, 1.05, 14.99]) assert.equal(field(tenths, bad).length, 1, String(bad));
});
